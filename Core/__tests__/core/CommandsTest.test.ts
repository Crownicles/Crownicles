import {
	describe, expect, it
} from "vitest";
import {
	CommandsTest, ITestCommand, parseTestCommandArgs, TypeKey
} from "../../src/core/CommandsTest";

const HOME: ITestCommand = {
	name: "home",
	description: "",
	commandFormat: "<level> [city]",
	typeWaited: {
		level: TypeKey.INTEGER, city: TypeKey.STRING
	},
	minArgs: 1
};

describe("parseTestCommandArgs", () => {
	it.each([
		["in order", ["3", "royal"]],
		["named with =", ["--city=royal", "--level=3"]],
		["named with a space", ["--city", "royal", "--level", "3"]],
		["beyond the awaited ones", ["3", "royal", "ignored"]]
	])("reads arguments %s", (_case, args) => {
		expect(parseTestCommandArgs(args, HOME.typeWaited!)).toEqual(["3", "royal"]);
	});
});

describe("CommandsTest", () => {
	it.each([
		["without the optional argument", HOME, ["3"]],
		["with every argument", HOME, ["3", "royal"]],
		["of a command waiting for none", {
			name: "heal", description: ""
		}, []]
	])("accepts the arguments %s", (_case, command, args) => {
		expect(CommandsTest.isGoodFormat(command, args)).toEqual({
			good: true, description: ""
		});
	});

	it.each([
		["a missing argument", HOME, [], "`test home <level> *[city]*`"],
		["a wrong type", HOME, ["high"], "`<level>` : `INTEGER`(###)\n**Format reçu** : `STRING`(texte)"],
		["an argument for a command waiting for none", {
			name: "heal", description: ""
		}, ["3"], "`test heal`"]
	])("refuses %s and shows the right format", (_case, command, args, description) => {
		const check = CommandsTest.isGoodFormat(command, args);

		expect(check.good).toBe(false);
		expect(check.description).toContain(description);
	});

	it("lists a command once in its category, whatever its aliases", () => {
		const command = {
			...HOME, category: "Home"
		};
		CommandsTest.testCommandsArray = {
			home: command, house: command, heal: {
				name: "heal", description: "", category: "Player"
			}
		};

		expect(CommandsTest.getAllCommandsFromCategory("Home")).toEqual([command]);
		expect(CommandsTest.getTestCommand("HOUSE")).toBe(command);
	});
});
