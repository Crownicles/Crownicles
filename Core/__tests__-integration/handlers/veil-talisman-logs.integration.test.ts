import {
	afterAll, beforeAll, beforeEach, describe, expect, it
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
import {
	initModel as initGloryPoints, LogsPlayersGloryPoints
} from "../../src/core/database/logs/models/LogsPlayersGloryPoints";
import {
	initModel as initPveResults, LogsPveFightsResults, PVE_FIGHT_WINNER
} from "../../src/core/database/logs/models/LogsPveFightsResults";
import {
	KING_GUARD_FIGHT_WINNER, LogsKingGuardFightsResults
} from "../../src/core/database/logs/models/LogsKingGuardFightsResults";
import { LogsQuestRequests } from "../../src/core/database/logs/requests/LogsQuestRequests";
import { ClassConstants } from "../../../Lib/src/constants/ClassConstants";
import { dateToLogs } from "../../../Lib/src/utils/TimeUtils";
import {
	logPlayerFight, setupKingGuardFightsTable
} from "../_fightsLogsSetup";

const SINCE = new Date(2026, 10, 14, 12);
const AT = dateToLogs(SINCE);
const AFFECTION_ID = 3;

describe("counts of the veil talisman quest", () => {
	let env: IntegrationTestEnvironment;
	let playerId: number;
	let otherId: number;

	async function logGuardFight(date: number, affectionId: number | null = null): Promise<void> {
		await LogsKingGuardFightsResults.create({
			playerId, classId: ClassConstants.CLASSES_ID.KNIGHT, guardClassId: ClassConstants.CLASSES_ID.PALADIN, guardLevel: 120,
			turn: 10, winner: KING_GUARD_FIGHT_WINNER.GUARD, playerLevel: null, guardId: null, affectionId, date
		});
	}

	async function logBoss(monsterId: string, winner: number, date: number, fighterId = playerId): Promise<void> {
		await LogsPveFightsResults.create({
			playerId: fighterId, monsterId, monsterLevel: 50, monsterFightPoints: 100, monsterAttack: 1, monsterDefense: 1, monsterSpeed: 1, turn: 5, winner, date
		});
	}

	beforeAll(async () => {
		env = await setupIntegrationDb("veil_talisman_logs");
		initLogsPlayers(env.sequelize);
		initFightsResults(env.sequelize);
		initGloryPoints(env.sequelize);
		initPveResults(env.sequelize);
		await env.sequelize.sync();
		await setupKingGuardFightsTable(env.sequelize);
	}, 60_000);

	afterAll(async () => {
		await env?.teardown();
	}, 60_000);

	beforeEach(async () => {
		for (const model of [LogsKingGuardFightsResults, LogsPlayersGloryPoints, LogsFightsResults, LogsPveFightsResults, LogsPlayers]) {
			await model.destroy({ where: {} });
		}
		playerId = (await LogsPlayers.create({ keycloakId: "veiled" })).id;
		otherId = (await LogsPlayers.create({ keycloakId: "other" })).id;
	});

	it("counts the ranked fights the player started since the date, king guards included and friendly fights excluded", async () => {
		await logPlayerFight({ initiatorId: playerId, defenderId: otherId, date: AT });
		await logPlayerFight({ initiatorId: playerId, defenderId: otherId, date: AT - 1 });
		await logPlayerFight({ initiatorId: otherId, defenderId: playerId, date: AT + 10 });
		await logPlayerFight({ initiatorId: playerId, defenderId: otherId, date: AT + 10, friendly: true });
		await logGuardFight(AT + 20);
		await logGuardFight(AT - 1);

		expect(await LogsQuestRequests.countRankedFightsSince("veiled", SINCE)).toBe(2);
		expect(await LogsQuestRequests.countRankedFightsSince("unknown", SINCE)).toBe(0);
	});

	it("only counts the fights the player started with an affection when asked to", async () => {
		await logPlayerFight({ initiatorId: playerId, defenderId: otherId, date: AT });
		await LogsFightsResults.update({ player2AffectionId: AFFECTION_ID }, { where: {} });
		expect(await LogsQuestRequests.countRankedFightsSince("veiled", SINCE, true)).toBe(0);

		await LogsFightsResults.update({ fightInitiatorAffectionId: AFFECTION_ID }, { where: {} });
		await logGuardFight(AT + 1, AFFECTION_ID);
		await logGuardFight(AT + 1);
		expect(await LogsQuestRequests.countRankedFightsSince("veiled", SINCE, true)).toBe(2);
	});

	it("counts each boss once, when it was beaten since the date, a draw included", async () => {
		await logBoss("spider", PVE_FIGHT_WINNER.PLAYER, AT);
		await logBoss("spider", PVE_FIGHT_WINNER.PLAYER, AT + 1);
		await logBoss("mermaid", PVE_FIGHT_WINNER.DRAW, AT + 2);
		await logBoss("kraken", PVE_FIGHT_WINNER.MONSTER, AT + 3);
		await logBoss("turtle", PVE_FIGHT_WINNER.PLAYER, AT - 1);
		await logBoss("yukiOnna", PVE_FIGHT_WINNER.PLAYER, AT + 4, otherId);

		expect(await LogsQuestRequests.countDifferentBossesBeatenSince("veiled", SINCE)).toBe(2);
	});
});
