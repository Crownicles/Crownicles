import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import { TokensConstants } from "../../../Lib/src/constants/TokensConstants";

type CrowniclesDailyModule = typeof import("../../src/core/bot/cronJobs/CrowniclesDaily");
type MissionsControllerModule = typeof import("../../src/core/missions/MissionsController");
type CampaignDataModule = typeof import("../../src/data/Campaign");

describe("daily max tokens mission catch-up", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let CrowniclesDaily: CrowniclesDailyModule["CrowniclesDaily"];
	let MissionsController: MissionsControllerModule["MissionsController"];
	let CampaignData: CampaignDataModule["CampaignData"];

	beforeAll(async () => {
		env = await setupCoreForTests("dailymaxtokens");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		MissionSlot = models.MissionSlot as ModelStatic<MissionSlotType>;
		PlayerMissionsInfo = models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		CrowniclesDaily = loadProductionModule<CrowniclesDailyModule>("core/bot/cronJobs/CrowniclesDaily").CrowniclesDaily;
		MissionsController = loadProductionModule<MissionsControllerModule>("core/missions/MissionsController").MissionsController;
		CampaignData = loadProductionModule<CampaignDataModule>("data/Campaign").CampaignData;
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await MissionSlot.destroy({
				truncate: true, force: true
			});
			await PlayerMissionsInfo.destroy({
				truncate: true, force: true
			});
			await Player.destroy({
				truncate: true, force: true
			});
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
	});

	async function seed(keycloakId: string, tokens: number, expiresAt: Date | null): Promise<MissionSlotType> {
		const player = await Player.create({
			keycloakId, tokens
		});
		return MissionSlot.create({
			playerId: player.id,
			missionId: "maxTokensReached",
			missionVariant: 0,
			missionObjective: 1,
			numberDone: 0,
			expiresAt,
			gemsToWin: 0,
			xpToWin: 100,
			pointsToWin: 100,
			moneyToWin: 100
		});
	}

	const tomorrow = (): Date => new Date(Date.now() + 24 * 60 * 60 * 1000);

	it("completes the mission of a player sitting at the token cap", async () => {
		const slot = await seed("maxtokens-capped", TokensConstants.MAX, tomorrow());

		await CrowniclesDaily.maxTokensReachedMissions();

		await slot.reload();
		expect(slot.numberDone).toBe(1);
	});

	it("leaves the mission untouched below the token cap", async () => {
		const slot = await seed("maxtokens-below", TokensConstants.MAX - 1, tomorrow());

		await CrowniclesDaily.maxTokensReachedMissions();

		await slot.reload();
		expect(slot.numberDone).toBe(0);
	});

	it("completes the campaign slot, which never expires", async () => {
		const slot = await seed("maxtokens-campaign", TokensConstants.MAX, null);

		await CrowniclesDaily.maxTokensReachedMissions();

		await slot.reload();
		expect(slot.numberDone).toBe(1);
	});

	it("lets the next mission update reward the campaign mission it completed and hand out the next one (#5201)", async () => {
		const missions = CampaignData.getMissions();
		const maxTokensIndex = missions.findIndex(mission => mission.missionId === "maxTokensReached");
		const maxTokensMission = missions[maxTokensIndex];
		const created = await Player.create({
			keycloakId: "maxtokens-campaign-advance", tokens: TokensConstants.MAX
		});
		await PlayerMissionsInfo.create({
			playerId: created.id,
			campaignBlob: "1".repeat(maxTokensIndex).padEnd(missions.length, "0"),
			campaignProgression: maxTokensIndex + 1
		});
		await MissionSlot.create({
			playerId: created.id,
			missionId: maxTokensMission.missionId,
			missionVariant: maxTokensMission.missionVariant,
			missionObjective: maxTokensMission.missionObjective,
			numberDone: 0,
			expiresAt: null,
			gemsToWin: maxTokensMission.gemsToWin,
			xpToWin: maxTokensMission.xpToWin,
			pointsToWin: 0,
			moneyToWin: maxTokensMission.moneyToWin
		});

		await CrowniclesDaily.maxTokensReachedMissions();
		// Any action updates the missions, opening /missions included
		const player = await Player.findOne({
			where: { id: created.id }, rejectOnEmpty: true
		});
		await MissionsController.update(player, [], { missionId: "commandMission" });

		const missionInfo = await PlayerMissionsInfo.findOne({
			where: { playerId: created.id }, rejectOnEmpty: true
		});
		expect(missionInfo.campaignBlob[maxTokensIndex]).toBe("1");
		expect(missionInfo.campaignProgression).toBeGreaterThan(maxTokensIndex + 1);
		expect(missionInfo.gems).toBeGreaterThanOrEqual(maxTokensMission.gemsToWin);
		const campaignSlot = await MissionSlot.findOne({
			where: {
				playerId: created.id, expiresAt: null
			},
			rejectOnEmpty: true
		});
		expect(campaignSlot.missionId).toBe(missions[missionInfo.campaignProgression - 1].missionId);
		expect(campaignSlot.isCompleted()).toBe(false);
	});

	it("does not complete the next campaign mission handed out on the same row since the read", async () => {
		const missions = CampaignData.getMissions();
		const nextMission = missions[missions.findIndex(mission => mission.missionId === "maxTokensReached") + 1];
		const player = await Player.create({
			keycloakId: "maxtokens-campaign-race", tokens: TokensConstants.MAX
		});
		// A player update committed after the read completed maxTokensReached and handed out the next mission on this row
		const slot = await MissionSlot.create({
			playerId: player.id,
			missionId: nextMission.missionId,
			missionVariant: nextMission.missionVariant,
			missionObjective: nextMission.missionObjective,
			numberDone: 0,
			expiresAt: null,
			gemsToWin: nextMission.gemsToWin,
			xpToWin: nextMission.xpToWin,
			pointsToWin: 0,
			moneyToWin: nextMission.moneyToWin
		});
		const readSpy = vi.spyOn(env.crownicles.gameDatabase.sequelize, "query")
			.mockResolvedValueOnce([[{ id: slot.id }], undefined] as never);

		try {
			await CrowniclesDaily.maxTokensReachedMissions();
		}
		finally {
			readSpy.mockRestore();
		}

		await slot.reload();
		expect(slot.numberDone).toBe(0);
	});

	it("does not revive an expired mission", async () => {
		// Wide margin: the SQL guard compares against the server's `NOW()`, which may drift from the Node clock
		const slot = await seed("maxtokens-expired", TokensConstants.MAX, new Date(Date.now() - 24 * 60 * 60 * 1000));

		await CrowniclesDaily.maxTokensReachedMissions();

		await slot.reload();
		expect(slot.numberDone).toBe(0);
	});
});
