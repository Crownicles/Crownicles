import { botConfig } from "../../../bootstrap";
import {
	TestAiConstants, TestAiError
} from "../../../../../Lib/src/constants/TestAiConstants";
import { CrowniclesLogger } from "../../../../../Lib/src/logs/CrowniclesLogger";
import {
	getCallCost, HAIKU, ModelSettings, OPUS, SONNET
} from "./ClaudeModels";
import { askClaude } from "./ClaudeApi";
import {
	buildDocumentation, buildRequestText, INSTRUCTIONS, TestCommandsRequest
} from "./AssistantPrompt";
import {
	getMonthlySpending, getRemainingBudget
} from "./TestAiBudget";
import { TestAiCalls } from "./TestAiCall";
import {
	findIssueNumber, Issue, readIssue
} from "./IssueReader";
import {
	CommandsTest, ITestCommand
} from "../../CommandsTest";
import { parseTestCommand } from "../TestCommandRunner";

/**
 * Start of a command as a player types it in Discord, that Claude sometimes copies from the documentation
 */
const DISCORD_PREFIX = /^\/?test\s+(?:command[a-z]*:\s*)?/iu;

const CHAIN_SEPARATOR = "&&";

/**
 * Category of the test commands acting on every player of the server
 */
const GLOBAL_CATEGORY = "Global action";

const ANSWER_SCHEMA = {
	type: "object",
	properties: {
		commands: {
			type: "array", items: { type: "string" }
		},
		explanation: { type: "string" }
	},
	required: ["commands", "explanation"],
	additionalProperties: false
};

type Answer = {
	commands: string[];
	explanation: string;
};

type RunnableSuggestion = Answer & { affectsEveryone: boolean };

export type TestCommandsSuggestion = RunnableSuggestion & {

	/** What the calls of this suggestion cost, in dollars */
	cost: number;

	/** What the player can still spend this month, in dollars */
	remainingBudget: number;
};

export class TestCommandsAssistantError extends Error {
	constructor(public readonly reason: TestAiError, public readonly details = "") {
		super(`${reason} ${details}`.trim());
	}
}

function getModelSettings(request: TestCommandsRequest): ModelSettings {
	if (request.rejectedCommands.length > 0) {
		return OPUS;
	}
	return request.issue ? SONNET : HAIKU;
}

/**
 * Ask Claude and keep what the call cost, even when its answer is unusable: it is paid anyway
 */
async function askForCommands(request: TestCommandsRequest): Promise<Answer> {
	const settings = getModelSettings(request);
	const answer = await askClaude(settings, {
		instructions: INSTRUCTIONS,
		documentation: buildDocumentation(),
		images: request.issue?.images ?? [],
		text: buildRequestText(request),
		schema: ANSWER_SCHEMA
	});
	await TestAiCalls.record({
		...answer.tokens,
		keycloakId: request.keycloakId,
		model: settings.model,
		request: request.text.slice(0, TestAiConstants.MAX_REQUEST_LENGTH),
		costMicroDollars: getCallCost(settings, answer.tokens)
	});
	if (!answer.isComplete) {
		throw new Error(`Incomplete answer: ${answer.stopReason}`);
	}
	return JSON.parse(answer.text) as Answer;
}

/**
 * Commands as the game reads them: one by one and without what a player types around them in Discord
 */
function normalizeCommands(commands: string[]): string[] {
	return commands.flatMap(command => command.split(CHAIN_SEPARATOR))
		.map(command => command.trim().replace(DISCORD_PREFIX, ""))
		.filter(command => command.length > 0);
}

/**
 * Whether the game can run a suggested command: it exists and its arguments have the right format
 */
function isRunnable(testCommand: string): boolean {
	const {
		command, args
	} = parseTestCommand(testCommand);
	if (testCommand.length > TestAiConstants.MAX_COMMAND_LENGTH || !Object.hasOwn(CommandsTest.testCommandsArray, command.toLowerCase())) {
		return false;
	}
	return CommandsTest.isGoodFormat(CommandsTest.getTestCommand(command), args).good;
}

function affectsEveryone({ category }: ITestCommand): boolean {
	return category === GLOBAL_CATEGORY;
}

/**
 * Answer of Claude to the request, its failures being logged and turned into an error to tell the player
 */
async function getAnswer(request: TestCommandsRequest): Promise<Answer> {
	if (!botConfig.ANTHROPIC_API_KEY) {
		throw new TestCommandsAssistantError(TestAiConstants.ERRORS.NOT_CONFIGURED);
	}
	if (getRemainingBudget(await getMonthlySpending(request.keycloakId)) <= 0) {
		throw new TestCommandsAssistantError(TestAiConstants.ERRORS.BUDGET_SPENT, `${botConfig.AI_MONTHLY_BUDGET} $`);
	}
	try {
		return await askForCommands(request);
	}
	catch (error) {
		CrowniclesLogger.errorWithObj("The Claude API could not suggest test commands", error);
		throw new TestCommandsAssistantError(TestAiConstants.ERRORS.API_FAILURE);
	}
}

/**
 * Commands which cannot be suggested: the ones the game cannot run, or the ones over the limit
 */
function getRefusedCommands(commands: string[]): string[] {
	const isTooLong = commands.length > TestAiConstants.MAX_COMMANDS
		|| commands.join("\n").length > TestAiConstants.MAX_COMMANDS_TOTAL_LENGTH;
	return isTooLong ? commands : commands.filter(command => !isRunnable(command));
}

/**
 * Issue mentioned in the text of a request, if any
 */
async function findIssue({ text }: TestCommandsRequest): Promise<Issue | undefined> {
	const number = findIssueNumber(text);
	if (number === null) {
		return undefined;
	}
	try {
		return await readIssue(number);
	}
	catch (error) {
		CrowniclesLogger.warn(`Could not read issue ${number}: ${String(error)}`);
		throw new TestCommandsAssistantError(TestAiConstants.ERRORS.UNREADABLE_ISSUE, `#${number}`);
	}
}

/**
 * Suggest commands the game can run. An answer it cannot run goes back once to Claude
 */
async function suggestRunnableCommands(request: TestCommandsRequest): Promise<RunnableSuggestion> {
	const answer = await getAnswer(request);
	const commands = normalizeCommands(answer.commands);
	const explanation = answer.explanation.slice(0, TestAiConstants.MAX_EXPLANATION_LENGTH);
	if (commands.length === 0) {
		throw new TestCommandsAssistantError(TestAiConstants.ERRORS.NO_COMMAND, explanation);
	}
	const refusedCommands = getRefusedCommands(commands);
	if (refusedCommands.length === 0) {
		return {
			commands, explanation, affectsEveryone: commands.some(command => affectsEveryone(CommandsTest.getTestCommand(parseTestCommand(command).command)))
		};
	}
	if (request.invalidCommands) {
		throw new TestCommandsAssistantError(
			TestAiConstants.ERRORS.INVALID_COMMANDS,
			refusedCommands.join("\n").slice(0, TestAiConstants.MAX_EXPLANATION_LENGTH)
		);
	}
	return await suggestRunnableCommands({
		...request, invalidCommands: refusedCommands
	});
}

/**
 * Ask Claude for the test commands matching a free text request, which may mention an issue to reproduce. Nothing is
 * executed
 * @throws TestCommandsAssistantError when no runnable command can be suggested
 */
export async function suggestTestCommands(request: TestCommandsRequest): Promise<TestCommandsSuggestion> {
	const issue = await findIssue(request);
	const previousSpending = await getMonthlySpending(request.keycloakId);
	const suggestion = await suggestRunnableCommands({
		...request, ...issue && { issue }
	});
	const spending = await getMonthlySpending(request.keycloakId);
	return {
		...suggestion, cost: spending - previousSpending, remainingBudget: getRemainingBudget(spending)
	};
}
