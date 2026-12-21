import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import { QueryInterface } from "sequelize";
import {
	IntegrationTestEnvironment, setupIntegrationDb
} from "../_setup";
import {
	down, ONBOARDING_ORDER, up
} from "../../src/core/database/game/migrations/087-onboarding-campaign-reorder";
import { CampaignData } from "../../src/data/Campaign";
import {
	down as restoreReportMission, up as migrateSpendTokenMission
} from "../../src/core/database/game/migrations/089-campaign-spend-token";
import { up as insertHelp } from "../../src/core/database/game/migrations/090-campaign-help-mission";
import {
	down as restoreXp, up as migrateXp
} from "../../src/core/database/game/migrations/102-onboarding-campaign-xp";

const CAMPAIGN_LENGTH = 149;

type Row = {
	campaignProgression: number;
	campaignBlob: string;
	missionId: string;
	missionVariant: number;
	numberDone: number;
	missionObjective: number;
	gemsToWin: number;
	xpToWin: number;
	moneyToWin: number;
	saveBlob: string | null;
};

let env: IntegrationTestEnvironment;

function context(): QueryInterface {
	return env.sequelize.getQueryInterface();
}

function blob(prefix: string): string {
	return prefix.padEnd(CAMPAIGN_LENGTH, "0");
}

async function insertPlayer(id: number, player: { level: number; classId: number; progression: number; blob: string; slot: { missionId: string; missionVariant: number; missionObjective?: number; numberDone: number } }): Promise<void> {
	await env.sequelize.query(`INSERT INTO players (id, level, class) VALUES (${id}, ${player.level}, ${player.classId})`);
	await env.sequelize.query(`INSERT INTO player_missions_info (playerId, campaignProgression, campaignBlob) VALUES (${id}, ${player.progression}, '${player.blob}')`);
	await env.sequelize.query(`INSERT INTO mission_slots (playerId, missionId, missionVariant, missionObjective, numberDone, gemsToWin, xpToWin, moneyToWin, saveBlob, expiresAt)
		VALUES (${id}, '${player.slot.missionId}', ${player.slot.missionVariant}, ${player.slot.missionObjective ?? 1}, ${player.slot.numberDone}, 1, 10, 0, 'saved', NULL)`);
}

async function row(id: number): Promise<Row> {
	const [rows] = await env.sequelize.query(`
		SELECT pmi.campaignProgression, pmi.campaignBlob, ms.missionId, ms.missionVariant, ms.numberDone,
		       ms.missionObjective, ms.gemsToWin, ms.xpToWin, ms.moneyToWin, ms.saveBlob
		FROM player_missions_info pmi JOIN mission_slots ms ON ms.playerId = pmi.playerId AND ms.expiresAt IS NULL
		WHERE pmi.playerId = ${id}
	`);
	return rows[0] as Row;
}

describe("087-onboarding-campaign-reorder migration", () => {
	beforeAll(async () => {
		env = await setupIntegrationDb("campaign_reorder");
		// Umzug creates its table before running any migration: the migrations look there for their former name
		await env.sequelize.query("CREATE TABLE SequelizeMeta (name VARCHAR(255) PRIMARY KEY)");
		await env.sequelize.query("CREATE TABLE players (id INT PRIMARY KEY, level INT NOT NULL, class INT NOT NULL)");
		await env.sequelize.query("CREATE TABLE player_missions_info (playerId INT PRIMARY KEY, campaignProgression INT NOT NULL, campaignBlob VARCHAR(255) NOT NULL)");
		await env.sequelize.query(`CREATE TABLE mission_slots (id INT AUTO_INCREMENT PRIMARY KEY, playerId INT NOT NULL, missionId TEXT, missionVariant INT, missionObjective INT,
			numberDone INT, gemsToWin INT, xpToWin INT, moneyToWin INT, saveBlob TEXT, expiresAt DATETIME NULL)`);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		for (const table of ["players", "player_missions_info", "mission_slots"]) {
			await env.sequelize.query(`DELETE FROM ${table}`);
		}
	});

	it("aligns active onboarding rewards with new assignments without resetting progress", async () => {
		const previous = [
			[2, "commandReport", 20], [3, "earnMoney", 25], [6, "findOrBuyItem", 20],
			[9, "drinkPotion", 25], [10, "commandMap", 40], [12, "visitCityNpc", 30]
		] as const;
		for (const [id, missionId, xp] of previous) {
			await insertPlayer(id, {
				level: 10, classId: 1, progression: id, blob: blob("1".repeat(id - 1)),
				slot: {
					missionId, missionVariant: id === 12 ? 2 : 0,
					missionObjective: id === 3 ? 100 : 1, numberDone: id === 3 ? 60 : 0
				}
			});
			await env.sequelize.query(`UPDATE mission_slots SET xpToWin = ${xp} WHERE playerId = ${id}`);
		}
		const params = { context: context() };
		await up(params);
		await migrateSpendTokenMission(params);
		await insertHelp(params);
		const before = await Promise.all(previous.map(([id]) => row(id)));
		await migrateXp(params);
		await migrateXp(params);
		for (const [index, [id]] of previous.entries()) {
			const current = await row(id);
			const mission = CampaignData.getMissions()[current.campaignProgression - 1];
			expect(current).toEqual({ ...before[index], xpToWin: mission.xpToWin });
			expect(current.missionId).toBe(mission.missionId);
		}
		expect((await row(3)).numberDone).toBe(60);
		await restoreXp(params);
		expect(await Promise.all(previous.map(([id]) => row(id)))).toEqual(before);
	});

	it("keeps a newcomer who already consulted the missions on its first report", async () => {
		await insertPlayer(1, {
			level: 1, classId: 0, progression: 2, blob: blob("1"), slot: { missionId: "commandReport", missionVariant: 0, numberDone: 0 }
		});
		await up({ context: context() });
		const result = await row(1);
		expect(result.campaignBlob.slice(0, 3)).toBe("100");
		expect(result.campaignProgression).toBe(2);
		expect(result.missionId).toBe("commandReport");
	});

	it("moves a player waiting on level 5 to the item it has not found yet, keeping every completion", async () => {
		await insertPlayer(2, {
			level: 3, classId: 0, progression: 5, blob: blob("1111"), slot: { missionId: "reachLevel", missionVariant: 0, missionObjective: 5, numberDone: 3 }
		});
		await up({ context: context() });
		const result = await row(2);
		expect(result.campaignBlob.split("1").length - 1).toBe(4);
		expect(result.campaignProgression).toBe(4);
		expect(result.missionId).toBe("findOrBuyItem");
		expect(result.numberDone).toBe(0);
	});

	it("keeps the progress of a player whose current mission stays the first one left", async () => {
		await insertPlayer(3, {
			level: 1, classId: 0, progression: 3, blob: blob("11"), slot: { missionId: "earnMoney", missionVariant: 0, missionObjective: 100, numberDone: 60 }
		});
		await up({ context: context() });
		const result = await row(3);
		expect(result.campaignProgression).toBe(3);
		expect(result.missionId).toBe("earnMoney");
		expect(result.numberDone).toBe(60);
	});

	it("keeps the level progress of a player still waiting on level 5 once everything before it is done", async () => {
		// Everything but reachLevel 5 (previous position 5) and what follows the class is done.
		await insertPlayer(4, {
			level: 4, classId: 2, progression: 5, blob: blob("1111011111111110"), slot: { missionId: "reachLevel", missionVariant: 0, missionObjective: 5, numberDone: 4 }
		});
		await up({ context: context() });
		const result = await row(4);
		expect(result.campaignProgression).toBe(13);
		expect(result.missionId).toBe("reachLevel");
		expect(result.numberDone).toBe(4);
	});

	it("leaves players past the reordered missions untouched", async () => {
		const veteran = blob("1111111111111111111101");
		await insertPlayer(5, {
			level: 40, classId: 3, progression: 21, blob: veteran, slot: { missionId: "anyFight", missionVariant: 0, numberDone: 0 }
		});
		await up({ context: context() });
		const result = await row(5);
		expect(result.campaignBlob).toBe(veteran);
		expect(result.campaignProgression).toBe(21);
		expect(result.missionId).toBe("anyFight");
	});

	it("moves the missions a veteran left open with their completion, without touching their current mission", async () => {
		// Migration 064 inserted commandMap (previous position 10) and visitCityNpc (previous position 12) into the blob of every player
		const veteran = `111111111010${"1".repeat(91)}`;
		await insertPlayer(8, {
			level: 120, classId: 3, progression: 104, blob: blob(veteran), slot: { missionId: "anyFight", missionVariant: 0, numberDone: 2 }
		});
		await up({ context: context() });
		const result = await row(8);
		const newPosition = (previous: number): number => ONBOARDING_ORDER.indexOf(previous) + 1;
		expect(result.campaignBlob.indexOf("0") + 1).toBe(newPosition(10));
		expect(result.campaignBlob.indexOf("0", newPosition(10)) + 1).toBe(newPosition(12));
		expect(result.campaignBlob.slice(16)).toBe(blob(veteran).slice(16));
		expect(result).toMatchObject({
			campaignProgression: 104, missionId: "anyFight", numberDone: 2
		});

		await down({ context: context() });
		expect((await row(8)).campaignBlob).toBe(blob(veteran));
	});

	it("points every reordered player at the mission campaign.json now holds at its position", async () => {
		await insertPlayer(6, {
			level: 2, classId: 0, progression: 4, blob: blob("111"), slot: { missionId: "travelHours", missionVariant: 1, numberDone: 0 }
		});
		await up({ context: context() });
		const result = await row(6);
		const expected = CampaignData.getMissions()[result.campaignProgression - 1];
		expect(result.missionId).toBe(expected.missionId);
		expect(result.missionVariant).toBe(expected.missionVariant);
	});

	it("is undone by down()", async () => {
		const before = blob("1111");
		await insertPlayer(7, {
			level: 3, classId: 0, progression: 5, blob: before, slot: { missionId: "reachLevel", missionVariant: 0, missionObjective: 5, numberDone: 3 }
		});
		await up({ context: context() });
		await down({ context: context() });
		const result = await row(7);
		expect(result.campaignBlob).toBe(before);
		expect(result.campaignProgression).toBe(5);
		expect(result.missionId).toBe("reachLevel");
		expect(result.numberDone).toBe(3);
	});

	describe("089-campaign-spend-token migration", () => {
		it("replaces only the active second mission while keeping rewards and campaign completion state", async () => {
			await insertPlayer(10, {
				level: 1, classId: 0, progression: 2, blob: blob("1"), slot: {missionId: "commandReport", missionVariant: 0, numberDone: 0}
			});
			const before = await row(10);
			await migrateSpendTokenMission({context: context()});
			expect(await row(10)).toEqual({...before, missionId: "spendTokens", numberDone: 0, saveBlob: null});
		});

		it("does not reopen completed campaigns or change another active mission", async () => {
			await insertPlayer(11, {
				level: 100, classId: 3, progression: 0, blob: "1".repeat(CAMPAIGN_LENGTH), slot: {missionId: "commandReport", missionVariant: 0, numberDone: 1}
			});
			await insertPlayer(12, {
				level: 2, classId: 0, progression: 3, blob: blob("11"), slot: {missionId: "earnMoney", missionVariant: 0, missionObjective: 100, numberDone: 60}
			});
			const finished = await row(11);
			const other = await row(12);
			await migrateSpendTokenMission({context: context()});
			expect(await row(11)).toEqual(finished);
			expect(await row(12)).toEqual(other);
		});

		it("preserves secondary report missions and already converted campaign missions", async () => {
			await insertPlayer(13, {
				level: 1, classId: 0, progression: 2, blob: blob("1"), slot: {missionId: "spendTokens", missionVariant: 0, numberDone: 0}
			});
			await env.sequelize.query(`INSERT INTO mission_slots (playerId, missionId, missionVariant, missionObjective, numberDone, gemsToWin, xpToWin, moneyToWin, saveBlob, expiresAt)
				VALUES (13, 'commandReport', 0, 1, 0, 2, 20, 30, 'secondary', '2030-01-01 00:00:00')`);
			const before = await row(13);
			await migrateSpendTokenMission({context: context()});
			expect(await row(13)).toEqual(before);
			const [secondary] = await env.sequelize.query("SELECT missionId, numberDone, saveBlob FROM mission_slots WHERE expiresAt IS NOT NULL");
			expect(secondary).toEqual([{missionId: "commandReport", numberDone: 0, saveBlob: "secondary"}]);
		});

		it("can be run again without resetting progress and restores the report mission on rollback", async () => {
			await insertPlayer(14, {
				level: 1, classId: 0, progression: 2, blob: blob("1"), slot: {missionId: "commandReport", missionVariant: 0, numberDone: 0}
			});
			await migrateSpendTokenMission({context: context()});
			await env.sequelize.query("UPDATE mission_slots SET numberDone = 1 WHERE playerId = 14");
			await migrateSpendTokenMission({context: context()});
			expect((await row(14)).numberDone).toBe(1);
			await restoreReportMission({context: context()});
			expect(await row(14)).toMatchObject({missionId: "commandReport", missionVariant: 0, missionObjective: 1, numberDone: 0, campaignProgression: 2, campaignBlob: blob("1")});
		});
	});
});
