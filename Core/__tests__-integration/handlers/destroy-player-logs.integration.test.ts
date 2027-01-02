import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	IntegrationTestEnvironment, setupIntegrationDb
} from "../_setup";
import {
	initModel as initLogsPlayers, LogsPlayers
} from "../../src/core/database/logs/models/LogsPlayers";
import {
	initModel as initFightsResults, LogsFightsResults
} from "../../src/core/database/logs/models/LogsFightsResults";
import { setupKingGuardFightsTable } from "../_fightsLogsSetup";
import { LogsQuestRequests } from "../../src/core/database/logs/requests/LogsQuestRequests";
import { findOrCreateLogsPlayer } from "../../src/core/database/logs/LogsPlayerResolver";
import { commandInfo } from "../../src/commands/admin/testCommands/Player/DestroyPlayerTestCommand";
import { ClassConstants } from "../../../Lib/src/constants/ClassConstants";
import { getDateLogs } from "../../../Lib/src/utils/TimeUtils";
import type Player from "../../src/core/database/game/models/Player";
import type { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";

// Only the logs are checked here: the game rows the command destroys are left to their own models
vi.mock("../../src/core/database/game/models/InventoryInfo", () => ({ default: { destroy: vi.fn() } }));
vi.mock("../../src/core/database/game/models/InventorySlot", () => ({ default: { destroy: vi.fn() } }));
vi.mock("../../src/core/database/game/models/Player", () => ({ default: { destroy: vi.fn() } }));
vi.mock("../../src/core/database/game/models/MissionSlot", () => ({ default: { destroy: vi.fn() } }));
vi.mock("../../src/core/database/game/models/PlayerMissionsInfo", () => ({ default: { destroy: vi.fn() } }));
vi.mock("../../src/core/database/game/models/DwarfPetsSeen", () => ({ DwarfPetsSeen: { destroy: vi.fn() } }));

const KEYCLOAK_ID = "destroyed-tester";

let env: IntegrationTestEnvironment;

beforeAll(async () => {
	env = await setupIntegrationDb("destroy_player_logs");
	initLogsPlayers(env.sequelize);
	initFightsResults(env.sequelize);
	await env.sequelize.sync();
	await setupKingGuardFightsTable(env.sequelize);
}, 60_000);

afterAll(async () => {
	if (env) {
		await env.teardown();
	}
}, 60_000);

beforeEach(async () => {
	await LogsFightsResults.destroy({ where: {} });
	await LogsPlayers.destroy({ where: {} });
});

async function logRankedWin(initiatorId: number, defenderId: number): Promise<void> {
	await LogsFightsResults.create({
		fightInitiatorId: initiatorId,
		fightInitiatorPoints: 0,
		player2Id: defenderId,
		player2Points: 0,
		turn: 10,
		winner: 1,
		friendly: false,
		fightInitiatorClassId: ClassConstants.CLASSES_ID.KNIGHT,
		player2ClassId: ClassConstants.CLASSES_ID.KNIGHT,
		date: getDateLogs()
	});
}

describe("test command destroying the player", () => {
	it("starts a new history in the logs, so the quests and the events played once start afresh", async () => {
		const tester = await LogsPlayers.create({ keycloakId: KEYCLOAK_ID });
		const opponent = await LogsPlayers.create({ keycloakId: "opponent" });
		await logRankedWin(tester.id, opponent.id);
		expect(await LogsQuestRequests.countRankedFightsSince(KEYCLOAK_ID, new Date(0))).toBe(1);

		if (!commandInfo.execute) {
			throw new Error("The destroy test command has no execute function");
		}
		await commandInfo.execute({
			id: 1, keycloakId: KEYCLOAK_ID
		} as Player, [], [], {} as PacketContext);

		expect(await LogsQuestRequests.countRankedFightsSince(KEYCLOAK_ID, new Date(0))).toBe(0);
		expect((await findOrCreateLogsPlayer(KEYCLOAK_ID))?.id).not.toBe(tester.id);

		// The former history stays in the logs, under the renamed account
		expect(await LogsFightsResults.count()).toBe(1);
		expect((await LogsPlayers.findByPk(tester.id))?.keycloakId.startsWith(`${KEYCLOAK_ID}~`)).toBe(true);
	});
});
