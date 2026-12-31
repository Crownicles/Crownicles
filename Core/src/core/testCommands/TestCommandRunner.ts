import { CommandTestPacketRes } from "../../../../Lib/src/packets/commands/CommandTestPacket";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandsTest, ITestCommand, parseTestCommandArgs
} from "../CommandsTest";
import { Player } from "../database/game/models/Player";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

/**
 * What became of an executed command
 */
export type TestCommandOutcome = {
	command: string;

	/** Answer of the command, empty when it has nothing to say */
	message: string;

	/** Why the command failed, absent when it succeeded */
	error?: Error;
};

type TestCommandExecution = {
	player: Player;
	response: CrowniclesPacket[];
	context: PacketContext;
};

/**
 * Parse test command string and extract arguments
 */
export function parseTestCommand(testCommand: string): {
	command: string; args: string[];
} {
	let args: string[];
	try {
		args = testCommand.split(" ")
			.slice(1);
	}
	catch {
		args = [];
	}

	const command = testCommand.split(" ")[0];

	return {
		command, args
	};
}

/**
 * Execute a command found with its name
 */
async function runTestCommand(testCommand: ITestCommand, args: string[], {
	player, response, context
}: TestCommandExecution): Promise<string> {
	// Parse arguments to support named arguments
	const parsedArgs = testCommand.typeWaited
		? parseTestCommandArgs(args, testCommand.typeWaited).values
		: args;
	return await testCommand.execute?.(player, parsedArgs, response, context) ?? "";
}

/**
 * Execute a single test command. A failure is told by its outcome, never thrown
 */
async function executeTestCommand(testCommandStr: string, execution: TestCommandExecution): Promise<TestCommandOutcome> {
	const {
		command, args
	} = parseTestCommand(testCommandStr);
	const fail = (error: Error, message: string): TestCommandOutcome => ({
		command: testCommandStr, message, error
	});

	let testCommand: ITestCommand;
	try {
		testCommand = CommandsTest.getTestCommand(command);
	}
	catch (e) {
		const error = e as Error;
		return fail(error, `:x: | Commande test ${command} inexistante : \`\`\`${error.stack}\`\`\``);
	}

	// Check if the test command has the good arguments
	const format = CommandsTest.isGoodFormat(testCommand, args);
	if (!format.good) {
		return fail(new Error(format.description), format.description);
	}

	try {
		return {
			command: testCommandStr, message: await runTestCommand(testCommand, args, execution)
		};
	}
	catch (e) {
		const error = e as Error;
		CrowniclesLogger.errorWithObj(`Error while executing test command ${command}`, error);
		return fail(error, `:x: | Une erreur est survenue pendant la commande test ${command} : \`\`\`${error.stack}\`\`\``);
	}
}

/**
 * Execute test commands one after the other, whatever failed before
 * @param testCommands
 * @param execution
 * @param onOutcome - Called after each command, before the next one runs
 */
export async function executeTestCommands(
	testCommands: string[],
	execution: TestCommandExecution,
	onOutcome?: (outcome: TestCommandOutcome) => void
): Promise<TestCommandOutcome[]> {
	const outcomes: TestCommandOutcome[] = [];
	for (const testCommand of testCommands) {
		const outcome = await executeTestCommand(testCommand, execution);
		outcomes.push(outcome);
		onOutcome?.(outcome);
	}
	return outcomes;
}

/**
 * Execute test commands, each one answering with a message of its own
 */
export async function executeAndDisplayTestCommands(testCommands: string[], execution: TestCommandExecution): Promise<void> {
	await executeTestCommands(testCommands, execution, ({
		command, message, error
	}) => {
		if (message) {
			execution.response.push(makePacket(CommandTestPacketRes, {
				commandName: parseTestCommand(command).command,
				result: message,
				isError: error !== undefined
			}));
		}
	});
}
