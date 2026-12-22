import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, createNoopLogsDatabase, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { DailyMission as DailyMissionType } from "../../src/core/database/game/models/DailyMission";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import type { MissionsCompletedPacket } from "../../../Lib/src/packets/events/MissionsCompletedPacket";
import { MissionType } from "../../../Lib/src/types/CompletedMission";
import { NumberChangeReason } from "../../../Lib/src/constants/LogsConstants";
import { TokensConstants } from "../../../Lib/src/constants/TokensConstants";
import { MissionDifficulty } from "../../src/core/missions/MissionDifficulty";

type CrowniclesDailyModule = typeof import("../../src/core/bot/cronJobs/CrowniclesDaily");
type MissionsControllerModule = typeof import("../../src/core/missions/MissionsController");

const MISSION_ID = "maxTokensReached";

const IN_ONE_HOUR = 3_600_000;

const REWARD = {
	xpToWin: 10, pointsToWin: 100, moneyToWin: 100
};

/**
 * A mission can be completed outside a mission update: by the daily job, or when assigned to a player already meeting it.
 * The next update rewards it. Completing the daily mission runs a nested update (dailyStreak) which rewards it first,
 * while the enclosing update still holds the slot it read before.
 */
describe("mission completed outside a mission update", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let DailyMission: ModelStatic<DailyMissionType>;
	let CrowniclesDaily: CrowniclesDailyModule["CrowniclesDaily"];
	let MissionsController: MissionsControllerModule["MissionsController"];
	let finishedMissionLogs: unknown[] = [];

	beforeAll(async () => {
		env = await setupCoreForTests("missionpaidonce");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		MissionSlot = models.MissionSlot as ModelStatic<MissionSlotType>;
		PlayerMissionsInfo = models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		DailyMission = models.DailyMission as ModelStatic<DailyMissionType>;
		CrowniclesDaily = loadProductionModule<CrowniclesDailyModule>("core/bot/cronJobs/CrowniclesDaily").CrowniclesDaily;
		MissionsController = loadProductionModule<MissionsControllerModule>("core/missions/MissionsController").MissionsController;
		env.crownicles.setLogsDatabaseForTests(createNoopLogsDatabase((method, args) => {
			if (method === "logMissionFinished") {
				finishedMissionLogs.push(args[1]);
			}
		}));
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await DailyMission.destroy({
				truncate: true, force: true
			});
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
		await DailyMission.create({
			id: 0,
			missionId: "commandMission",
			missionObjective: 1,
			missionVariant: 0,
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0,
			lastDate: new Date()
		});
		finishedMissionLogs = [];
	});

	async function createCappedPlayer(keycloakId: string): Promise<PlayerType> {
		const player = await Player.create({
			keycloakId, tokens: TokensConstants.MAX
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		return player;
	}

	async function createSlot(playerId: number, numberDone: number, expiresAt: Date): Promise<void> {
		await MissionSlot.create({
			playerId,
			missionId: MISSION_ID,
			missionVariant: 0,
			missionObjective: 1,
			numberDone,
			expiresAt,
			gemsToWin: 0,
			...REWARD
		});
	}

	async function updateCompletingTheDailyMission(playerId: number): Promise<CrowniclesPacket[]> {
		const player = await Player.findByPk(playerId, { rejectOnEmpty: true });
		const response: CrowniclesPacket[] = [];
		await MissionsController.update(player, response, { missionId: "commandMission" });
		return response;
	}

	async function expectPaidOnce(playerId: number, response: CrowniclesPacket[], reward: typeof REWARD): Promise<void> {
		const completedMissions = (response.filter(packet => packet.constructor.name === "MissionsCompletedPacket") as MissionsCompletedPacket[])
			.flatMap(packet => packet.missions);
		expect(completedMissions.filter(mission => mission.missionType === MissionType.NORMAL)).toHaveLength(1);
		expect(completedMissions.filter(mission => mission.missionType === MissionType.DAILY)).toHaveLength(1);
		expect(finishedMissionLogs).toEqual([MISSION_ID]);
		const player = await Player.findByPk(playerId, { rejectOnEmpty: true });
		expect({
			xpToWin: player.experience, pointsToWin: player.score, moneyToWin: player.money
		}).toEqual(reward);
	}

	it("pays once a mission completed by the daily job", async () => {
		const player = await createCappedPlayer("paidonce-job");
		await createSlot(player.id, 0, new Date(Date.now() + IN_ONE_HOUR));
		await CrowniclesDaily.maxTokensReachedMissions();

		const response = await updateCompletingTheDailyMission(player.id);

		await expectPaidOnce(player.id, response, REWARD);
	});

	it("pays once a mission already completed when assigned", async () => {
		const player = await createCappedPlayer("paidonce-assigned");
		const slot = await MissionsController.addMissionToPlayer(player, MISSION_ID, MissionDifficulty.EASY);
		expect(slot.isCompleted()).toBe(true);

		const response = await updateCompletingTheDailyMission(player.id);

		await expectPaidOnce(player.id, response, {
			xpToWin: slot.xpToWin, pointsToWin: slot.pointsToWin, moneyToWin: slot.moneyToWin
		});
	});

	it("counts the money of the completed mission for another mission progressed by the same update", async () => {
		const player = await createCappedPlayer("paidonce-other-mission");
		await DailyMission.update({ missionId: "earnMoney" }, { where: { id: 0 } });
		await createSlot(player.id, 1, new Date(Date.now() + IN_ONE_HOUR));
		const earnMoney = await MissionSlot.create({
			playerId: player.id,
			missionId: "earnMoney",
			missionVariant: 0,
			missionObjective: 10_000,
			numberDone: 0,
			expiresAt: new Date(Date.now() + IN_ONE_HOUR),
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0
		});

		await player.addMoney({
			response: [], amount: 1, reason: NumberChangeReason.TEST, ignoreBlessing: true
		});

		await earnMoney.reload();
		expect(earnMoney.numberDone).toBe(1 + REWARD.moneyToWin);
	});

	it("rewards, without announcing it as expired, a mission completed in time but not rewarded before its expiry", async () => {
		const player = await createCappedPlayer("paidonce-expired");
		await createSlot(player.id, 1, new Date(Date.now() - IN_ONE_HOUR));

		const response = await updateCompletingTheDailyMission(player.id);

		await expectPaidOnce(player.id, response, REWARD);
		expect(response.map(packet => packet.constructor.name)).not.toContain("MissionsExpiredPacket");
	});
});
