import { readdir } from "fs/promises";
import { isAnId } from "../../../Lib/src/utils/StringUtils";
import {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import Player from "./database/game/models/Player";
import { importCompiledFolderExports } from "./utils/DynamicImportUtils";

export enum TypeKey {
	INTEGER = "INTEGER",
	ID = "ID",
	STRING = "STRING"
}

const TYPE_EXAMPLES: Record<TypeKey, string> = {
	[TypeKey.ID]: "0a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c (voir `/test command:myids`)",
	[TypeKey.INTEGER]: "###",
	[TypeKey.STRING]: "texte"
};

const NAMED_ARGUMENT_PREFIX = "--";

type ArgumentTypes = { [argName: string]: TypeKey };

/**
 * Arguments as typed after the name of a command
 */
export type TestCommandArguments = string[];

export type ExecuteTestCommandLike = (player: Player, args: TestCommandArguments, response: CrowniclesPacket[], context: PacketContext) => string | Promise<string>;

export interface ITestCommand {
	name: string;
	aliases?: string[];
	commandFormat?: string;
	typeWaited?: ArgumentTypes;
	minArgs?: number; // Minimum number of arguments required (for optional params)
	description: string;
	execute?: ExecuteTestCommandLike;
	category?: string;
}

type FormatCheck = {
	good: boolean;

	/** What is wrong with the arguments, empty when they are good */
	description: string;
};

type TestCommandModule = {
	commandInfo: ITestCommand;
};

/**
 * Format the type waited for the command
 * @param typeWaited
 */
export function formatTypeWaited(typeWaited: TypeKey): string {
	return `\`${typeWaited}\`(${TYPE_EXAMPLES[typeWaited]})`;
}

function getArgumentType(value: string): TypeKey {
	if (isAnId(value)) {
		return TypeKey.ID;
	}
	return isNaN(parseInt(value, 10)) ? TypeKey.STRING : TypeKey.INTEGER;
}

/**
 * Whole syntax of a command, with its optional arguments in italics
 */
function formatSyntax({
	name, commandFormat = ""
}: ITestCommand): string {
	return `\`test ${name} ${commandFormat.replace(/\[([^\]]+)\]/gu, "*[$1]*")}\``;
}

/**
 * Values of named arguments, in the order the command waits for them
 */
function parseNamedArguments(args: TestCommandArguments, typeWaited: ArgumentTypes): TestCommandArguments {
	const values = new Map<string, string>();
	for (let i = 0; i < args.length; i++) {
		const equalIndex = args[i].indexOf("=");
		if (equalIndex !== -1) {
			values.set(args[i].substring(NAMED_ARGUMENT_PREFIX.length, equalIndex), args[i].substring(equalIndex + 1));
		}
		else if (i + 1 < args.length) {
			// The value is the next argument
			values.set(args[i].substring(NAMED_ARGUMENT_PREFIX.length), args[i + 1]);
			i++;
		}
	}
	return Object.keys(typeWaited).map(argName => values.get(argName))
		.filter(value => value !== undefined);
}

/**
 * Values of the arguments of a command, either in order or named: --argName=value or --argName value
 */
export function parseTestCommandArgs(args: TestCommandArguments, typeWaited: ArgumentTypes): TestCommandArguments {
	return args[0]?.startsWith(NAMED_ARGUMENT_PREFIX)
		? parseNamedArguments(args, typeWaited)
		: args.slice(0, Object.keys(typeWaited).length);
}

/**
 * What is wrong with the arguments given to a command, or an empty string when they are good
 */
function findFormatError(testCommand: ITestCommand, args: TestCommandArguments): string {
	const {
		name, typeWaited, minArgs
	} = testCommand;
	if (!typeWaited) {
		return args.length === 0 ? "" : `❌ Mauvais format pour la commande test ${name}\n\n**Format attendu :** \`test ${name}\``;
	}

	const argNames = Object.keys(typeWaited);
	const values = parseTestCommandArgs(args, typeWaited);
	if (values.length < (minArgs ?? argNames.length)) {
		return `❌ Mauvais nombre d'arguments pour la commande test ${name}\n\n**Format attendu :** ${formatSyntax(testCommand)}\n\n**Astuce :** Vous pouvez utiliser des arguments nommés : \`--argName=value\` ou \`--argName value\``;
	}

	const wrongIndex = values.findIndex((value, index) => {
		const expectedType = typeWaited[argNames[index]];
		return expectedType !== TypeKey.STRING && getArgumentType(value) !== expectedType;
	});
	if (wrongIndex === -1) {
		return "";
	}
	const argName = argNames[wrongIndex];
	return `❌ Mauvais argument pour la commande test ${name}

**Format attendu** : ${formatSyntax(testCommand)}
**Format de l'argument** \`<${argName}>\` : ${formatTypeWaited(typeWaited[argName])}
**Format reçu** : ${formatTypeWaited(getArgumentType(values[wrongIndex]))}

**Astuce :** Vous pouvez utiliser des arguments nommés : \`--${argName}=value\``;
}

export abstract class CommandsTest {
	/**
	 * Commands by their name and by each of their aliases, in lower case
	 */
	static testCommandsArray: { [commandName: string]: ITestCommand };

	static testCommType: string[];

	/**
	 * Load all the test commands from source files
	 */
	static async init(): Promise<void> {
		CommandsTest.testCommandsArray = {};
		CommandsTest.testCommType = await readdir("dist/Core/src/commands/admin/testCommands");
		for (const category of CommandsTest.testCommType) {
			const testCommands = await importCompiledFolderExports(
				`commands/admin/testCommands/${category}`,
				(testCommandModule: TestCommandModule) => testCommandModule.commandInfo
			);
			for (const testCommand of testCommands.values()) {
				testCommand.category = category;
				CommandsTest.register(testCommand);
			}
		}
	}

	/**
	 * Say if the given args are the args awaited for the given command
	 * @param testCommand
	 * @param args
	 */
	static isGoodFormat(testCommand: ITestCommand, args: TestCommandArguments): FormatCheck {
		const description = findFormatError(testCommand, args);
		return {
			good: description === "", description
		};
	}

	/**
	 * Find a command by its name or one of its aliases
	 * @param commandName
	 * @throws Error if there is no such command
	 */
	static getTestCommand(commandName: string): ITestCommand {
		const testCommand = CommandsTest.testCommandsArray[commandName.toLowerCase()];
		if (!testCommand) {
			throw new Error(`Commande Test non définie : ${commandName}`);
		}
		return testCommand;
	}

	static getAllCommandsFromCategory(category: string): ITestCommand[] {
		// A command is there once by name and by alias
		return [...new Set(Object.values(CommandsTest.testCommandsArray))].filter(testCommand => testCommand.category === category);
	}

	private static register(testCommand: ITestCommand): void {
		for (const name of [testCommand.name, ...testCommand.aliases ?? []]) {
			CommandsTest.testCommandsArray[name.toLowerCase()] = testCommand;
		}
	}
}
