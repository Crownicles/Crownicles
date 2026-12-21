import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { DailyMission as DailyMissionType } from "../../src/core/database/game/models/DailyMission";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import {
	ALTERATION_END_CAUSES, ALTERATION_REMEDIES, AlterationConstants
} from "../../../Lib/src/constants/AlterationConstants";

type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type PlayerAlterationsModule = typeof import("../../src/core/alterations/PlayerAlterations");
type ActivityExitsModule = typeof import("../../src/core/report/ReportActivityExitService");
type PlayerAlterationEndedPacketModule = typeof import("../../../Lib/src/packets/events/PlayerAlterationEndedPacket");
type NotificationsModule = typeof import("../../src/core/alterations/AlterationNotifications");
type PacketUtilsModule = typeof import("../../src/core/utils/PacketUtils");
type NotificationMigration = typeof import("../../src/core/database/game/migrations/098-alteration-end-notifications");

const HOUR_MS = 3_600_000;
const RACE_ROUNDS = 5;

describe("an affection cured while it ends naturally", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let DailyMission: ModelStatic<DailyMissionType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let playerMod: PlayerModelModule;
	let alterations: PlayerAlterationsModule;
	let endedPacketModule: PlayerAlterationEndedPacketModule;

	beforeAll(async () => {
		env = await setupCoreForTests("affectioncurerace");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		DailyMission = env.crownicles.gameDatabase.sequelize.models.DailyMission as ModelStatic<DailyMissionType>;
		MissionSlot = env.crownicles.gameDatabase.sequelize.models.MissionSlot as ModelStatic<MissionSlotType>;
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		alterations = loadProductionModule<PlayerAlterationsModule>("core/alterations/PlayerAlterations");
		endedPacketModule = loadProductionModule<PlayerAlterationEndedPacketModule>("../../Lib/src/packets/events/PlayerAlterationEndedPacket");
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await DailyMission.destroy({ truncate: true, force: true });
			await MissionSlot.destroy({ truncate: true, force: true });
			await PlayerMissionsInfo.destroy({ truncate: true, force: true });
			await Player.destroy({ truncate: true, force: true });
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await DailyMission.create({
			id: 0,
			missionId: "doReports",
			missionObjective: 100,
			missionVariant: 0,
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0,
			lastDate: new Date()
		});
	});

	async function createDuePlayer(keycloakId: string): Promise<PlayerType> {
		const now = Date.now();
		const player = await Player.create({
			keycloakId,
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.HURT.id,
			affectionStartDate: new Date(now - 6 * HOUR_MS),
			affectionEndDate: new Date(now - HOUR_MS),
			affectionEndPending: true,
			affectionLastsUntilTrigger: false
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await MissionSlot.create({
			playerId: player.id,
			missionId: "recoverAlteration",
			missionVariant: 0,
			missionObjective: 100,
			numberDone: 0,
			expiresAt: new Date(now + HOUR_MS),
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0
		});
		return player;
	}

	it("arms existing active timers only, then announces both slots once without resolving the report", async ({ onTestFinished }) => {
		const migration = loadProductionModule<NotificationMigration>("core/database/game/migrations/098-alteration-end-notifications");
		const context = env.crownicles.gameDatabase.sequelize.getQueryInterface();
		const { PacketUtils } = loadProductionModule<PacketUtilsModule>("core/utils/PacketUtils");
		const { processDueAlterationNotifications } = loadProductionModule<NotificationsModule>("core/alterations/AlterationNotifications");
		const sent = vi.spyOn(PacketUtils, "sendNotifications").mockImplementation(() => undefined);
		onTestFinished(() => sent.mockRestore());
		const now = Date.now();
		const active = {
			effectId: Effect.WORKING.id,
			effectEndDate: new Date(now + HOUR_MS),
			affectionId: Effect.SICK.id,
			affectionEndDate: new Date(now + HOUR_MS)
		};
		const player = await Player.create({ ...active, keycloakId: "both-timers" });
		await Player.create({ ...active, keycloakId: "banned", banned: true });
		await Player.create({ ...active, keycloakId: "dead", effectId: Effect.DEAD.id });
		await createDuePlayer("already-expired");
		await migration.down({ context });
		await migration.up({ context });
		await player.reload();
		expect(player).toMatchObject({
			activityEndPending: true,
			affectionEndPending: true,
			affectionLastsUntilTrigger: false
		});
		await processDueAlterationNotifications(new Date(now));
		expect(sent).not.toHaveBeenCalled();

		const later = new Date(now + 2 * HOUR_MS);
		await runAllOrThrow(Array.from({ length: RACE_ROUNDS }, () => processDueAlterationNotifications(later)));
		await processDueAlterationNotifications(later);

		expect(sent.mock.calls.flatMap(([packets]) => packets)).toEqual([
			{ keycloakId: player.keycloakId, alterationIds: [Effect.WORKING.id, Effect.SICK.id] }
		]);
		await player.reload();
		expect(player.effectId).toBe(Effect.WORKING.id);
		expect(player.affectionId).toBe(Effect.SICK.id);
		expect(player.activityEndPending).toBe(false);
		expect(player.affectionEndPending).toBe(false);
	});

	it("rejects stale reads after a postponement and a cure, even across workers", async ({ onTestFinished }) => {
		const { PacketUtils } = loadProductionModule<PacketUtilsModule>("core/utils/PacketUtils");
		const { processDueAlterationNotifications } = loadProductionModule<NotificationsModule>("core/alterations/AlterationNotifications");
		const sent = vi.spyOn(PacketUtils, "sendNotifications").mockImplementation(() => undefined);
		onTestFinished(() => sent.mockRestore());
		const player = await createDuePlayer("postponed");
		const beforePostponement = await playerMod.Player.findByPk(player.id, { rejectOnEmpty: true });
		const later = new Date(Date.now() + HOUR_MS);
		await alterations.runUnderAlterationsLock(player, async locked => {
			locked.affectionEndDate = later;
			await locked.save();
		});
		const stale = await createDuePlayer("cured");
		const beforeCure = await playerMod.Player.findByPk(stale.id, { rejectOnEmpty: true });
		await alterations.runUnderAlterationsLock(stale, async locked => {
			alterations.emptyAffectionSlot(locked);
			await locked.save();
		});
		const read = vi.spyOn(playerMod.Player, "findAll").mockResolvedValueOnce([beforePostponement, beforeCure]);
		onTestFinished(() => read.mockRestore());
		await processDueAlterationNotifications();
		expect(sent).not.toHaveBeenCalled();
		await processDueAlterationNotifications(later);
		expect(sent).toHaveBeenCalledWith([{ keycloakId: player.keycloakId, alterationIds: [Effect.HURT.id] }]);
	});

	it("settles a burn exactly once whether or not a report precedes a forced wake", async () => {
		const { handleWakeUp } = loadProductionModule<ActivityExitsModule>("core/report/ReportActivityExitService");
		for (const reportFirst of [true, false]) {
			const player = await createDuePlayer(`wake-${reportFirst}`);
			await player.update({
				health: 40, effectId: Effect.SLEEPING.id, effectDuration: 120, effectEndDate: new Date(Date.now() + 2 * HOUR_MS),
				affectionId: Effect.BURNING.id, affectionHealthLost: 1, mapLinkId: 1, startTravelDate: new Date()
			});
			const response: CrowniclesPacket[] = [];
			if (reportFirst) {
				await alterations.runUnderAlterationsLock(player, locked => alterations.endFinishedAlterationsUnderLock(locked, {
					response, notify: true
				}));
			}
			await handleWakeUp(player, response);
			await player.reload();
			expect(player.affectionId).toBe(Effect.TIRED.id);
			expect(player.health).toBe(40 - (Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING) - 1));
			expect(response.filter(packet => packet instanceof endedPacketModule.PlayerAlterationEndedPacket)).toMatchObject([
				{ alterationId: Effect.BURNING.id, cause: ALTERATION_END_CAUSES.NATURAL }
			]);
			const mission = await MissionSlot.findOne({ where: { playerId: player.id, missionId: "recoverAlteration" } });
			expect(mission?.numberDone).toBe(2);
		}
	});

	it("ends the affection exactly once, counted and told once", async () => {
		for (let round = 0; round < RACE_ROUNDS; round++) {
			const player = await createDuePlayer(`affection-race-${round}`);
			const [curingPlayer, endingPlayer] = await runAllOrThrow([
				playerMod.Player.findByPk(player.id),
				playerMod.Player.findByPk(player.id)
			]) as [PlayerType, PlayerType];
			const responses: CrowniclesPacket[][] = [[], []];

			await runAllOrThrow([
				alterations.runUnderAlterationsLock(curingPlayer, async locked => {
					await alterations.cureAffectionUnderLock(locked, ALTERATION_REMEDIES.BED, {
						response: responses[0], notify: true
					});
				}),
				alterations.runUnderAlterationsLock(endingPlayer, locked => alterations.endFinishedAlterationsUnderLock(locked, {
					response: responses[1], notify: true
				}))
			]);

			const fresh = await Player.findByPk(player.id);
			expect(fresh?.affectionId).toBe(Effect.NO_EFFECT.id);
			const mission = await MissionSlot.findOne({
				where: {
					playerId: player.id, missionId: "recoverAlteration"
				}
			});
			expect(mission?.numberDone).toBe(1);
			const endPackets = responses.flat().filter(packet => packet instanceof endedPacketModule.PlayerAlterationEndedPacket);
			expect(endPackets).toHaveLength(1);
		}
	});
});
