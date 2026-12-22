import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { dispatch } from "./PacketDispatchFixture";
import "../../../src/core/packetHandlers/handlers/AccountAdventuresHandlers";
import { Player } from "../../../src/core/database/game/models/Player";
import { asPlayer } from "../ModelStubs";
import {
	CommandAccountAdventuresReq, CommandAccountAdventuresRes
} from "../../../../Lib/src/packets/commands/CommandAccountAdventuresPacket";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";

const VETERAN = {
	keycloakId: "veteran", level: 42, score: 9000, class: 5, money: 1234
};
const BEGINNER = {
	keycloakId: "beginner", level: 1, score: 100, class: 0, money: 10
};

describe("the adventures of two accounts, for a player choosing which one to keep", () => {
	beforeEach(() => {
		vi.spyOn(Player, "findAll").mockImplementation(options => {
			const { keycloakId } = options!.where as unknown as { keycloakId: string[] };
			return Promise.resolve([VETERAN, BEGINNER].filter(row => keycloakId.includes(row.keycloakId)).map(asPlayer));
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("describes the accounts which played, leaves out the one which never did, and does not create its character", async () => {
		const register = vi.spyOn(Player, "findOrCreate");

		const response = await dispatch(CommandAccountAdventuresReq, { keycloakIds: ["veteran", "never-played"] });

		expect(response).toEqual([
			makePacket(CommandAccountAdventuresRes, {
				adventures: [
					{
						keycloakId: "veteran", level: 42, score: 9000, classId: 5
					}
				]
			})
		]);
		expect(register).not.toHaveBeenCalled();
	});

	it.each([
		["more accounts than there are to choose from", ["veteran", "beginner", "third"]],
		["a single id outside a list", "veteran"],
		["an empty id", ["veteran", ""]],
		["an id which is not a text", [{ ne: "" }]]
	])("refuses %s, without reading any player", async (_reason, keycloakIds) => {
		const response = await dispatch(CommandAccountAdventuresReq, { keycloakIds });

		expect(response).toEqual([makePacket(ErrorInternalPacket, { reason: "Invalid account list" })]);
		expect(Player.findAll).not.toHaveBeenCalled();
	});
});
