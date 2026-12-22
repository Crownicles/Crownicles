import {
	afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { DailyMission as DailyMissionType } from "../../src/core/database/game/models/DailyMission";
import type {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import type { SmallEventClassPacket } from "../../../Lib/src/packets/smallEvents/SmallEventClassPacket";
import type { SmallEventReputationPacket } from "../../../Lib/src/packets/smallEvents/SmallEventReputationPacket";
import type { SmallEventWithKarma } from "../../../Lib/src/packets/smallEvents/SmallEventPacket";
import { KARMA_TIERS } from "../../../Lib/src/constants/KarmaConstants";
import { SmallEventBigBadKind } from "../../../Lib/src/types/SmallEventBigBadKind";
import { Effect } from "../../../Lib/src/types/Effect";

type ReportSmallEventModule = typeof import("../../src/core/report/ReportSmallEventService");
type EventKarmaModule = typeof import("../../src/core/smallEvents/eventKarma");
type LockedPlayerModule = typeof import("../../src/core/utils/withLockedPlayerAndMissions");
type BadEventModule = typeof import("../../../Lib/src/packets/smallEvents/SmallEventBigBadPacket");
type HealthAffectedModule = typeof import("../../../Lib/src/packets/events/PlayerHealthAffectedPacket");
type RandomUtilsModule = typeof import("../../../Lib/src/utils/RandomUtils");
type ClassConstantsModule = typeof import("../../../Lib/src/constants/ClassConstants");
type MapCacheModule = typeof import("../../src/core/maps/MapCache");
type LogsConstantsModule = typeof import("../../../Lib/src/constants/LogsConstants");

const HEALTH_GAIN = 3;
const OTHER_CLASS_ID = 17;
const INITIAL_HEALTH = 5;

describe("small event player state", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let DailyMission: ModelStatic<DailyMissionType>;
	let reportSmallEvent: ReportSmallEventModule;
	let randomUtils: RandomUtilsModule;
	let classConstants: ClassConstantsModule;
	let logsConstants: LogsConstantsModule;

	beforeAll(async () => {
		env = await setupCoreForTests("smalleventstate");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		MissionSlot = env.crownicles.gameDatabase.sequelize.models.MissionSlot as ModelStatic<MissionSlotType>;
		DailyMission = env.crownicles.gameDatabase.sequelize.models.DailyMission as ModelStatic<DailyMissionType>;
		reportSmallEvent = loadProductionModule<ReportSmallEventModule>("core/report/ReportSmallEventService");
		randomUtils = loadProductionModule<RandomUtilsModule>("../../Lib/src/utils/RandomUtils");
		classConstants = loadProductionModule<ClassConstantsModule>("../../Lib/src/constants/ClassConstants");
		logsConstants = loadProductionModule<LogsConstantsModule>("../../Lib/src/constants/LogsConstants");

		// The map cache is only filled by the start of the bot: no trip is on the continent here
		const { MapCache } = loadProductionModule<MapCacheModule>("core/maps/MapCache");
		MapCache.continentMapLinks = [];
	});

	afterEach(() => {
		vi.restoreAllMocks();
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
	});

	afterAll(async () => {
		await env?.teardown();
	});

	async function createDailyMission(): Promise<void> {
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
	}

	it("persists class event health before the doReports mission update", async () => {
		const player = await Player.create({
			keycloakId: "small-event-health",
			class: OTHER_CLASS_ID,
			health: INITIAL_HEALTH
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await MissionSlot.create({
			playerId: player.id,
			missionId: "earnMoney",
			missionVariant: 0,
			missionObjective: 100,
			numberDone: 0,
			expiresAt: new Date(Date.now() + 3_600_000),
			gemsToWin: 0,
			pointsToWin: 0,
			xpToWin: 0,
			moneyToWin: 0
		});
		await createDailyMission();
		vi.spyOn(randomUtils.RandomUtils.crowniclesRandom, "pick")
			.mockReturnValue(classConstants.ClassConstants.CLASS_SMALL_EVENT_INTERACTIONS_NAMES.WIN_HEALTH);
		vi.spyOn(randomUtils.RandomUtils, "rangedInt").mockReturnValue(HEALTH_GAIN);
		const response: CrowniclesPacket[] = [];

		await reportSmallEvent.executeSmallEvent(response, player, {} as PacketContext, "class");

		expect(response).toEqual(expect.arrayContaining([
			expect.objectContaining<Partial<SmallEventClassPacket>>({
				interactionName: classConstants.ClassConstants.CLASS_SMALL_EVENT_INTERACTIONS_NAMES.WIN_HEALTH
			})
		]));
		const freshPlayer = await Player.findByPk(player.id);
		expect(freshPlayer?.getHealthValue()).toBe(INITIAL_HEALTH + HEALTH_GAIN);
	});

	it("tells the player what their persisted karma is worth", async () => {
		const player = await Player.create({
			keycloakId: "small-event-reputation", class: OTHER_CLASS_ID, karma: -50
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await createDailyMission();
		const response: CrowniclesPacket[] = [];

		await reportSmallEvent.executeSmallEvent(response, player, {} as PacketContext, "reputation");

		expect(response).toEqual(expect.arrayContaining([expect.objectContaining<Partial<SmallEventReputationPacket>>({ tier: KARMA_TIERS.WANTED })]));
	});

	it("keeps every karma change made at the same time", async () => {
		const { applySmallEventKarmaUnderLock } = loadProductionModule<EventKarmaModule>("core/smallEvents/eventKarma");
		const { withLockedPlayerAndMissions } = loadProductionModule<LockedPlayerModule>("core/utils/withLockedPlayerAndMissions");
		const player = await Player.create({
			keycloakId: "small-event-karma", class: OTHER_CLASS_ID, karma: 49
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await createDailyMission();
		const packets: SmallEventWithKarma[] = Array.from({ length: 5 }, () => ({}));

		await Promise.all(packets.map(packet => withLockedPlayerAndMissions(player.id, lockedPlayer => applySmallEventKarmaUnderLock(lockedPlayer, [], packet, {
			amount: 1, reason: logsConstants.NumberChangeReason.ALTAR_SMALL_EVENT
		}))));

		expect((await Player.findByPk(player.id))?.karma).toBe(54);
		expect(packets.map(packet => packet.karma)).toEqual([1, 1, 1, 1, 1]);
	});

	it("reports the exact persisted loss once when a wound amplifies a hit", async () => {
		const { SmallEventBigBadPacket } = loadProductionModule<BadEventModule>("../../Lib/src/packets/smallEvents/SmallEventBigBadPacket");
		const { PlayerHealthAffectedPacket } = loadProductionModule<HealthAffectedModule>("../../Lib/src/packets/events/PlayerHealthAffectedPacket");
		const player = await Player.create({
			keycloakId: "small-event-hurt", class: OTHER_CLASS_ID, level: 100, health: 50,
			affectionId: Effect.HURT.id,
			affectionStartDate: new Date(),
			affectionEndDate: new Date(Date.now() + 3_600_000)
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await DailyMission.create({
			id: 0, missionId: "doReports", missionObjective: 100, missionVariant: 0,
			gemsToWin: 0, xpToWin: 0, pointsToWin: 0, moneyToWin: 0, lastDate: new Date()
		});
		vi.spyOn(randomUtils.RandomUtils.crowniclesRandom, "integer").mockReturnValueOnce(SmallEventBigBadKind.LIFE_LOSS);
		vi.spyOn(randomUtils.RandomUtils, "rangedInt").mockReturnValueOnce(17);
		const response: CrowniclesPacket[] = [];
		expect(player.getHealth()).toBe(50);

		await reportSmallEvent.executeSmallEvent(response, player, {} as PacketContext, "bigBad");

		expect((await Player.findByPk(player.id))?.getHealthValue()).toBe(24);
		expect(response.filter(packet => packet instanceof SmallEventBigBadPacket)).toMatchObject([{
			lifeLost: 26, extraDamage: { affectionId: Effect.HURT.id, amount: 9 }
		}]);
		expect(response.some(packet => packet instanceof PlayerHealthAffectedPacket)).toBe(false);
	});

	it("persists health atomically with mission state", async () => {
		const player = await Player.create({
			keycloakId: "direct-health",
			class: OTHER_CLASS_ID,
			health: INITIAL_HEALTH
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await createDailyMission();

		await player.addHealth({
			amount: HEALTH_GAIN,
			response: [],
			reason: logsConstants.NumberChangeReason.SMALL_EVENT
		});
		expect(player.getHealthValue()).toBe(INITIAL_HEALTH + HEALTH_GAIN);
		expect(player.changed("health")).toBe(false);

		const freshPlayer = await Player.findByPk(player.id);
		expect(freshPlayer?.getHealthValue()).toBe(INITIAL_HEALTH + HEALTH_GAIN);
	});

	it("heals without dirtying the caller when raw health exceeds its maximum", async () => {
		const player = await Player.create({
			keycloakId: "over-max-health",
			class: OTHER_CLASS_ID,
			health: 1_000_000
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await createDailyMission();
		expect(player.getHealthValue()).toBeGreaterThan(player.getMaxHealth());
		expect(player.changed()).toBe(false);

		await player.addHealth({
			amount: HEALTH_GAIN,
			response: [],
			reason: logsConstants.NumberChangeReason.SMALL_EVENT
		});

		expect(player.getHealthValue()).toBe(player.getMaxHealth());
		expect(player.changed()).toBe(false);
		const freshPlayer = await Player.findByPk(player.id);
		expect(freshPlayer?.getHealthValue()).toBe(player.getMaxHealth());
	});

	it("full-heals from the locked state when the clean caller is stale", async () => {
		const player = await Player.create({
			keycloakId: "stale-full-heal",
			class: OTHER_CLASS_ID,
			health: INITIAL_HEALTH
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await createDailyMission();
		const stalePlayer = await Player.findByPk(player.id);
		expect(stalePlayer).toBeTruthy();
		player.setHealthNoCheck(INITIAL_HEALTH + HEALTH_GAIN);
		await player.save();

		await stalePlayer!.addHealth({
			amount: stalePlayer!.getMaxHealth(),
			response: [],
			reason: logsConstants.NumberChangeReason.GUILD_DAILY,
			missionHealthParameter: {
				shouldPokeMission: true,
				overHealCountsForMission: false
			}
		});

		const freshPlayer = await Player.findByPk(player.id);
		expect(freshPlayer?.getHealthValue()).toBe(stalePlayer!.getMaxHealth());
	});
});
