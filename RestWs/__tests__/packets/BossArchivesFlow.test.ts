import {describe, expect, it, vi} from "vitest";
import {makePacket, PacketContext} from "../../../Lib/src/packets/CrowniclesPacket";
import {CommandReportBossLeaderboardRes, CommandReportBossPersonalRecordsRes} from "../../../Lib/src/packets/commands/CommandReportPacket";
import {BossLeaderboardReq, BossRecordsReq} from "../../../WsPackets/src/fromClient/BossArchivesReq";
import {makeFromClientPacket} from "../../../WsPackets/src/MakePackets";
import BossArchivesClientTranslator from "../../src/packets/fromClient/translators/BossArchivesClientTranslator";
import BossArchivesServerTranslator from "../../src/packets/fromServer/translators/BossArchivesServerTranslator";
import {resolvePlayerReference} from "../../src/services/PlayerReference";

const resolvePlayerName = vi.hoisted(() => vi.fn(async (): Promise<string | null> => "Aventurier"));
vi.mock("../../src/packets/fromServer/PlayerDisplay", () => ({resolvePlayerName}));
const CONTEXT: PacketContext = {keycloakId: "authenticated", frontEndOrigin: "websocket", frontEndSubOrigin: "", webSocket: {}};

describe("the castle archivist's records", () => {
	it("tells the player's victories with their story and favourite action", async () => {
		const result = await BossArchivesServerTranslator.records(CONTEXT, makePacket(CommandReportBossPersonalRecordsRes, {
			maximumTierClassIds: [12, 13],
			personalRecords: [{monsterId: "kraken", monsterLevel: 42, classId: 12, turns: 8, date: 1_700_000_000, actions: [{actionId: "simpleAttack", count: 2}, {actionId: "quickAttack", count: 5}]}]
		}));
		expect(result.leaderboardClassIds).toEqual([12, 13]);
		expect(result.personalRecords).toEqual([{monsterId: "kraken", monsterLevel: 42, classId: 12, turns: 8, date: 1_700_000_000_000, story: "swift", favouriteAction: {actionId: "quickAttack", count: 5}}]);
	});
	it("leaves the favourite action out when none was logged", async () => {
		const result = await BossArchivesServerTranslator.records(CONTEXT, makePacket(CommandReportBossPersonalRecordsRes, {
			maximumTierClassIds: [], personalRecords: [{monsterId: "leviathan", monsterLevel: 1, classId: 3, turns: 30, date: 1, actions: []}]
		}));
		expect(result.personalRecords[0]).not.toHaveProperty("favouriteAction");
		expect(result.personalRecords[0].story).toBe("long");
	});
	it("names the champions without leaking their accounts, and points out the reader", async () => {
		resolvePlayerName.mockResolvedValueOnce(null);
		const entry = {monsterId: "kraken", classId: 12, date: 1} as const;
		const result = await BossArchivesServerTranslator.leaderboard(CONTEXT, makePacket(CommandReportBossLeaderboardRes, {
			monsterId: "kraken", classId: 12, entries: [
				{...entry, playerKeycloakId: "private-champion", monsterLevel: 60, turns: 14},
				{...entry, playerKeycloakId: CONTEXT.keycloakId!, monsterLevel: 42, turns: 8}
			]
		}));
		expect(result).toMatchObject({monsterId: "kraken", classId: 12});
		expect(result.entries[0]).not.toHaveProperty("name");
		expect(result.entries[0]).toMatchObject({sameContext: false, monsterLevel: 60, turns: 14});
		expect(result.entries[1]).toMatchObject({name: "Aventurier", sameContext: true, monsterLevel: 42, turns: 8});
		expect(resolvePlayerReference(result.entries[0].playerRef)).toBe("private-champion");
		expect(JSON.stringify(result)).not.toContain("private-champion");
	});
	it("only asks for the leaderboards that exist", async () => {
		expect(await BossArchivesClientTranslator.records(CONTEXT, new BossRecordsReq())).toEqual({});
		expect(await BossArchivesClientTranslator.leaderboard(CONTEXT, makeFromClientPacket(BossLeaderboardReq, {monsterId: "kraken", classId: 12}))).toEqual({monsterId: "kraken", classId: 12});
		expect(() => BossArchivesClientTranslator.leaderboard(CONTEXT, {monsterId: "slime", classId: 12} as unknown as BossLeaderboardReq)).toThrow("Invalid boss leaderboard");
		expect(() => BossArchivesClientTranslator.leaderboard(CONTEXT, {monsterId: "kraken", classId: 1.5} as BossLeaderboardReq)).toThrow("Invalid boss leaderboard");
	});
});
