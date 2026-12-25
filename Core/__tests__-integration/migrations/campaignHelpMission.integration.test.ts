import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import { QueryInterface } from "sequelize";
import {
	IntegrationTestEnvironment, setupIntegrationDb
} from "../_setup";
import {
	down, up
} from "../../src/core/database/game/migrations/090-campaign-help-mission";
import { CampaignData } from "../../src/data/Campaign";

const PREVIOUS_CAMPAIGN_LENGTH = 149;
const HELP_POSITION = 7;

type Row = {
	campaignProgression: number;
	campaignBlob: string;
	missionId: string;
	missionVariant: number;
	numberDone: number;
};

let env: IntegrationTestEnvironment;

function context(): QueryInterface {
	return env.sequelize.getQueryInterface();
}

function blob(prefix: string): string {
	return prefix.padEnd(PREVIOUS_CAMPAIGN_LENGTH, "0");
}

async function insertPlayer(id: number, progression: number, campaignBlob: string, slotMissionId: string): Promise<void> {
	await env.sequelize.query(`INSERT INTO players (id) VALUES (${id})`);
	await env.sequelize.query(`INSERT INTO player_missions_info (playerId, campaignProgression, campaignBlob) VALUES (${id}, ${progression}, '${campaignBlob}')`);
	await env.sequelize.query(`INSERT INTO mission_slots (playerId, missionId, missionVariant, missionObjective, numberDone, gemsToWin, xpToWin, moneyToWin, saveBlob, expiresAt)
		VALUES (${id}, '${slotMissionId}', 0, 1, 0, 1, 10, 0, 'saved', NULL)`);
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

/** Position the campaign sends the player to once their current mission is completed */
function nextPositionAfterCurrent(result: Row): number {
	const completed = `${result.campaignBlob.slice(0, result.campaignProgression - 1)}1${result.campaignBlob.slice(result.campaignProgression)}`;
	return completed.indexOf("0") + 1;
}

describe("090-campaign-help-mission migration", () => {
	beforeAll(async () => {
		env = await setupIntegrationDb("campaign_help");
		await env.sequelize.query("CREATE TABLE players (id INT PRIMARY KEY, class INT DEFAULT 0, level INT DEFAULT 1)");
		await env.sequelize.query("CREATE TABLE player_missions_info (playerId INT PRIMARY KEY, campaignProgression INT NOT NULL, campaignBlob VARCHAR(255) NOT NULL)");
		await env.sequelize.query(`CREATE TABLE mission_slots (id INT AUTO_INCREMENT PRIMARY KEY, playerId INT NOT NULL, missionId TEXT, missionVariant INT, missionObjective INT,
			numberDone INT, gemsToWin INT, xpToWin INT, moneyToWin INT, saveBlob TEXT, expiresAt DATETIME NULL)`);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		for (const table of ["player_missions_info", "mission_slots", "players"]) {
			await env.sequelize.query(`DELETE FROM ${table}`);
		}
	});

	it("gives the help mission, right after the map, to a newcomer who has not reached it yet", async () => {
		await insertPlayer(1, 3, blob("11"), "earnMoney");
		await up({ context: context() });
		const result = await row(1);
		expect(result.campaignBlob).toHaveLength(CampaignData.getMissions().length);
		expect(result.campaignBlob[HELP_POSITION - 1]).toBe("0");
		expect(result.campaignProgression).toBe(3);
		expect(CampaignData.getMissions()[HELP_POSITION - 1].missionId).toBe("commandHelp");
	});

	it("sends a newcomer already in the first city to the help once their current mission is done", async () => {
		await insertPlayer(2, 7, blob("111111"), "visitCityNpc");
		await up({ context: context() });
		const result = await row(2);
		expect(result.campaignProgression).toBe(8);
		expect(CampaignData.getMissions()[result.campaignProgression - 1].missionId).toBe(result.missionId);
		expect(nextPositionAfterCurrent(result)).toBe(HELP_POSITION);
	});

	it("never sends back a player past the onboarding or done with the campaign", async () => {
		const veteranBlob = blob("1111111111111111111101");
		await insertPlayer(3, 21, veteranBlob, "anyFight");
		await insertPlayer(4, 0, "1".repeat(PREVIOUS_CAMPAIGN_LENGTH), "commandMission");
		await up({ context: context() });
		const veteran = await row(3);
		expect(veteran.campaignProgression).toBe(22);
		expect(veteran.campaignBlob.indexOf("0") + 1).toBe(22);
		expect(veteran.missionId).toBe("anyFight");
		const finished = await row(4);
		expect(finished.campaignProgression).toBe(0);
		expect(finished.campaignBlob).toBe("1".repeat(PREVIOUS_CAMPAIGN_LENGTH + 1));
	});

	it("skips help only for the veteran sent back to the map by migrations 065 and 087", async () => {
		const veteran = blob("11111001111111111100");
		await insertPlayer(1, 6, veteran, "commandMap");
		await insertPlayer(2, 6, blob("11111"), "commandMap");
		await up({ context: context() });
		const result = await row(1);
		expect(result.campaignProgression).toBe(6);
		expect(nextPositionAfterCurrent(result)).toBe(8);
		expect(nextPositionAfterCurrent(await row(2))).toBe(HELP_POSITION);
		await down({ context: context() });
		expect(await row(1)).toMatchObject({ campaignBlob: veteran, campaignProgression: 6, missionId: "commandMap" });
	});

	it.each([
		{ progression: 7, missionId: "visitCityNpc", next: 8 },
		{ progression: 8, missionId: "chooseClass", next: 9 }
	])("resumes at $next after completing $missionId and returning to help", async ({ progression, missionId, next }) => {
		await insertPlayer(1, progression, blob("1".repeat(progression - 1)), missionId);
		await up({ context: context() });
		const result = await row(1);
		expect(nextPositionAfterCurrent(result)).toBe(HELP_POSITION);
		await env.sequelize.query(`UPDATE player_missions_info SET campaignProgression = ${HELP_POSITION},
			campaignBlob = INSERT(campaignBlob, ${result.campaignProgression}, 1, '1')`);
		await env.sequelize.query("UPDATE mission_slots SET missionId = 'commandHelp'");
		await down({ context: context() });
		const { missionId: nextId, missionVariant, gemsToWin, xpToWin } = CampaignData.getMissions()[next];
		expect(await row(1)).toMatchObject({
			campaignProgression: next, campaignBlob: blob("1".repeat(progression)),
			missionId: nextId, missionVariant, gemsToWin, xpToWin, numberDone: 0, saveBlob: null
		});
	});

	it("retains a completed campaign slot when help was the last open mission", async () => {
		await insertPlayer(1, HELP_POSITION, "1111110".padEnd(PREVIOUS_CAMPAIGN_LENGTH + 1, "1"), "commandHelp");
		await down({ context: context() });
		expect(await row(1)).toMatchObject({
			campaignProgression: 0, campaignBlob: "1".repeat(PREVIOUS_CAMPAIGN_LENGTH),
			missionId: "depositPetInShelter", missionObjective: 1, numberDone: 1, saveBlob: null
		});
	});

	it("is undone by down(), moving a player on the help mission to the next one", async () => {
		await insertPlayer(5, 3, blob("11"), "earnMoney");
		await insertPlayer(6, 21, blob("1111111111111111111101"), "anyFight");
		await up({ context: context() });
		await insertPlayer(7, HELP_POSITION, "1111110".padEnd(PREVIOUS_CAMPAIGN_LENGTH + 1, "0"), "commandHelp");
		await down({ context: context() });
		expect(await row(5)).toMatchObject({
			campaignProgression: 3, campaignBlob: blob("11"), missionId: "earnMoney"
		});
		expect(await row(6)).toMatchObject({
			campaignProgression: 21, campaignBlob: blob("1111111111111111111101"), missionId: "anyFight"
		});
		expect(await row(7)).toMatchObject({
			campaignProgression: HELP_POSITION, missionId: "visitCityNpc", missionVariant: 2, numberDone: 0
		});
	});
});
