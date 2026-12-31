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

	/** Why the command failed, absent when it succeeded */
	error?: string;
};

/**
 * Execute a single test command
 * @returns why the command failed, or null when it succeeded
 */
async function executeSingleTestCommand(params: {
	testCommand: string;
	argsTest: string[];
	player: Player;
	response: CrowniclesPacket[];
	context: PacketContext;
}): Promise<string | null> {
	const {
		testCommand, argsTest, player, response, context
	} = params;

	let commandTestCurrent: ITestCommand;
	try {
		commandTestCurrent = CommandsTest.getTestCommand(testCommand);
	}
	catch (e) {
		const error = e as Error;
		response.push(makePacket(CommandTestPacketRes, {
			commandName: testCommand,
			result: `:x: | Commande test ${testCommand} inexistante : \`\`\`${error.stack}\`\`\``,
			isError: true
		}));
		return error.message;
	}

	// Check if the test command has the good arguments
	const testGoodFormat = CommandsTest.isGoodFormat(commandTestCurrent, argsTest);
	if (!testGoodFormat.good) {
		response.push(makePacket(CommandTestPacketRes, {
			commandName: testCommand,
			result: testGoodFormat.description,
			isError: true
		}));
		return testGoodFormat.description;
	}

	// Execute the test command
	try {
		// Parse arguments to support named arguments
		const parsedArgs = commandTestCurrent.typeWaited
			? parseTestCommandArgs(argsTest, commandTestCurrent.typeWaited).values
			: argsTest;

		const messageToDisplay = await commandTestCurrent.execute?.(player, parsedArgs, response, context);

		// Only send response if there's a message to display
		if (messageToDisplay) {
			response.push(makePacket(CommandTestPacketRes, {
				commandName: testCommand,
				result: messageToDisplay,
				isError: false
			}));
		}
		return null;
	}
	catch (e) {
		const error = e as Error;
		CrowniclesLogger.errorWithObj(`Error while executing test command ${testCommand}`, error);
		response.push(makePacket(CommandTestPacketRes, {
			commandName: testCommand,
			result: `:x: | Une erreur est survenue pendant la commande test ${testCommand} : \`\`\`${error.stack}\`\`\``,
			isError: true
		}));
		return error.message;
	}
}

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
 * Execute test commands one after the other, each one with its arguments
 */
export async function executeTestCommands(testCommands: string[], player: Player, response: CrowniclesPacket[], context: PacketContext): Promise<TestCommandOutcome[]> {
	const outcomes: TestCommandOutcome[] = [];
	for (const testCommandStr of testCommands) {
		const {
			command, args
		} = parseTestCommand(testCommandStr);
		const error = await executeSingleTestCommand({
			testCommand: command,
			argsTest: args,
			player,
			response,
			context
		});
		outcomes.push({
			command: testCommandStr, ...error !== null && { error }
		});
	}
	return outcomes;
}
