import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	CommandsTest, TypeKey
} from "../../../src/core/CommandsTest";
import { executeAndDisplayTestCommands, executeTestCommands } from "../../../src/core/testCommands/TestCommandRunner";
import { Player } from "../../../src/core/database/game/models/Player";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

describe("executeTestCommands", () => {
	beforeEach(() => {
		vi.spyOn(CrowniclesLogger, "errorWithObj").mockImplementation(() => undefined);
		CommandsTest.testCommandsArray = {
			money: {
				name: "money", description: "", typeWaited: { money: TypeKey.INTEGER }, execute: (_player, args): string => `${args[0]} pièces`
			},
			full: {
				name: "full", description: "", execute: (): string => {
					throw new Error("Inventaire plein");
				}
			}
		};
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("runs every command in order, whatever failed before, and tells what became of each", async () => {
		const response: CrowniclesPacket[] = [];
		const outcomes = await executeTestCommands(["full", "unknown", "money beaucoup", "money 5"], {
			player: {} as Player, response, context: {} as PacketContext
		});

		expect(outcomes.map(({
			command, message, error
		}) => [command, error?.message ?? message])).toEqual([
			["full", "Inventaire plein"],
			["unknown", expect.stringContaining("unknown")],
			["money beaucoup", expect.stringContaining("Mauvais argument")],
			["money 5", "5 pièces"]
		]);
		expect(response).toEqual([]);
	});

	it("displays each result in a message, in order", async () => {
		const response: CrowniclesPacket[] = [];
		await executeAndDisplayTestCommands(["full", "money 5"], {
			player: {} as Player, response, context: {} as PacketContext
		});

		expect(response).toMatchObject([{
			commandName: "full", isError: true
		}, {
			commandName: "money", isError: false, result: "5 pièces"
		}]);
	});
});
