import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { PetEntity as PetEntityType } from "../../src/core/database/game/models/PetEntity";
import type { SkyEvent as SkyEventType_ } from "../../src/core/database/game/models/SkyEvent";
import type { PlayerSkyObservation as PlayerSkyObservationType } from "../../src/core/database/game/models/PlayerSkyObservation";
import type { PlayerSpecialItem as PlayerSpecialItemType } from "../../src/core/database/game/models/PlayerSpecialItem";
import type { GlobalBlessing as GlobalBlessingType } from "../../src/core/database/game/models/GlobalBlessing";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import {
	AURORA_BANDS, SKY_EVENT_TYPES, SKY_SOURCES, SkyConstants
} from "../../../Lib/src/constants/SkyConstants";
import { QuestConstants } from "../../../Lib/src/constants/QuestConstants";
import { PetConstants } from "../../../Lib/src/constants/PetConstants";

type SkyObserveCommandModule = typeof import("../../src/commands/player/SkyObserveCommand");
type SkyEventModule = typeof import("../../src/core/database/game/models/SkyEvent");
type CraterModule = typeof import("../../src/core/smallEvents/crater");
type LockModule = typeof import("../../src/core/utils/withLockedPlayerAndMissionsSafe");
type BlessingModule = typeof import("../../src/core/blessings/BlessingManager");
type MapLinkModule = typeof import("../../src/data/MapLink");
type LogsReadModule = typeof import("../../src/core/database/logs/LogsReadRequests");
type MapCacheModule = typeof import("../../src/core/maps/MapCache");
type SkyRefreshModule = typeof import("../../src/core/sky/SkyRefresh");

const RACERS = 6;

const HOUR = 3_600_000;

describe("sky observations under concurrency", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let PetEntity: ModelStatic<PetEntityType>;
	let SkyEvent: ModelStatic<SkyEventType_>;
	let Observation: ModelStatic<PlayerSkyObservationType>;
	let SpecialItem: ModelStatic<PlayerSpecialItemType>;
	let SkyEvents: SkyEventModule["SkyEvents"];
	let observeCommand: InstanceType<SkyObserveCommandModule["default"]>;
	let roadId: number;

	beforeAll(async () => {
		env = await setupCoreForTests("skyobserve");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		PetEntity = models.PetEntity as ModelStatic<PetEntityType>;
		SkyEvent = models.SkyEvent as ModelStatic<SkyEventType_>;
		Observation = models.PlayerSkyObservation as ModelStatic<PlayerSkyObservationType>;
		SpecialItem = models.PlayerSpecialItem as ModelStatic<PlayerSpecialItemType>;
		SkyEvents = loadProductionModule<SkyEventModule>("core/database/game/models/SkyEvent").SkyEvents;
		const command = loadProductionModule<SkyObserveCommandModule>("commands/player/SkyObserveCommand").default;
		observeCommand = new command();
		await loadProductionModule<BlessingModule>("core/blessings/BlessingManager").BlessingManager.getInstance().init();
		const mapLinks = loadProductionModule<MapLinkModule>("data/MapLink").MapLinkDataController.instance;
		roadId = mapLinks.getLinksOfMainContinent()[0].id;
		// The map cache is built from the logs database, replaced by a no-op one here
		loadProductionModule<MapCacheModule>("core/maps/MapCache").MapCache.continentMapLinks = [roadId];

		// The astronomer memory is read from the logs, replaced by a no-op database here
		vi.spyOn(loadProductionModule<LogsReadModule>("core/database/logs/LogsReadRequests").LogsReadRequests, "getLastSmallEventDate").mockResolvedValue(null);
	});

	afterAll(async () => {
		vi.restoreAllMocks();
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			for (const model of [Observation, SpecialItem, SkyEvent, PetEntity, PlayerMissionsInfo, Player]) {
				await (model as ModelStatic<PlayerType>).destroy({
					truncate: true, force: true
				});
			}
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await pinInertDailyMission(env);
	});

	async function createAstronomer(withPet = false): Promise<PlayerType> {
		const pet = withPet
			? await PetEntity.create({
				typeId: 1, sex: "m", lovePoints: PetConstants.MAX_LOVE_POINTS
			})
			: null;
		const player = await Player.create({
			keycloakId: `astronomer-${Date.now()}-${Math.random()}`, money: 0, experience: 0, mapLinkId: roadId, petId: pet?.id ?? null, level: 10
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await SpecialItem.create({
			playerId: player.id, itemId: "telescope"
		});
		return player;
	}

	function running(type: typeof SKY_EVENT_TYPES[keyof typeof SKY_EVENT_TYPES], payload: object): Promise<boolean> {
		return SkyEvents.planIfAbsent({
			type,
			externalId: `test-${type}`,
			startDate: new Date(Date.now() - HOUR),
			endDate: new Date(Date.now() + HOUR),
			payload: payload as never,
			source: SKY_SOURCES.FALLBACK
		});
	}

	async function observeConcurrently(player: PlayerType): Promise<CrowniclesPacket[]> {
		const responses = await Promise.all(Array.from({ length: RACERS }, async () => {
			const response: CrowniclesPacket[] = [];
			await observeCommand.execute(response, (await Player.findByPk(player.id))!, {} as never);
			return response;
		}));
		return responses.flat();
	}

	function observations(packets: CrowniclesPacket[]): object[] {
		return packets.map(packet => (packet as unknown as { observation?: object }).observation).filter(observation => observation !== undefined);
	}

	it("rewards one observation per player and per event, whatever the number of clicks racing", async () => {
		const player = await createAstronomer();
		await running(SKY_EVENT_TYPES.RENDEZVOUS, {
			asteroid: {
				name: "Velorine", distanceLunar: 3, diameterMeters: 30, hazardous: false, closeApproach: Date.now()
			}
		});

		const packets = await observeConcurrently(player);

		expect(observations(packets)).toHaveLength(1);
		expect(await Observation.count({ where: { playerId: player.id } })).toBe(1);
		const reward = SkyConstants.OBSERVATION_REWARDS[SKY_EVENT_TYPES.RENDEZVOUS];
		const step = QuestConstants.SKY_NOTEBOOK.STEP_REWARDS.observeAsteroid;
		expect((await Player.findByPk(player.id))!.money).toBe(reward.money + step.money);
	});

	it("gives the pet a single chance per aurora night", async () => {
		const player = await createAstronomer(true);
		await running(SKY_EVENT_TYPES.AURORA, {
			kp: 9, band: AURORA_BANDS.CONTINENT
		});

		const packets = await observeConcurrently(player);

		const results = observations(packets) as { auroraPet?: object }[];
		expect(results).toHaveLength(1);
		expect(results[0].auroraPet).toBeDefined();
		expect(await Observation.count({ where: { playerId: player.id } })).toBe(1);
	});

	it("gives the loot of a crater once, two reports racing for it", async () => {
		const player = await createAstronomer();
		const mapLink = loadProductionModule<MapLinkModule>("data/MapLink").MapLinkDataController.instance.getById(roadId);
		await running(SKY_EVENT_TYPES.FIREBALL, {
			startMapId: mapLink.startMap, endMapId: mapLink.endMap, impactEnergy: 0.1
		});
		const crater = loadProductionModule<CraterModule>("core/smallEvents/crater").smallEventFuncs;
		const lock = loadProductionModule<LockModule>("core/utils/withLockedPlayerAndMissionsSafe").withLockedPlayerAndMissionsSafe;

		const responses = await Promise.all(Array.from({ length: RACERS }, async () => {
			const response: CrowniclesPacket[] = [];
			await lock((await Player.findByPk(player.id))!, "race", async lockedPlayer => {
				if (await crater.canBeExecuted(lockedPlayer, {} as never)) {
					await crater.executeSmallEvent(lockedPlayer, { response } as never);
				}
			});
			return response;
		}));

		expect(responses.flat().filter(packet => packet.constructor.name === "SmallEventCraterPacket")).toHaveLength(1);
		const [ironRows] = await env.crownicles.gameDatabase.sequelize.query(
			`SELECT quantity FROM material WHERE playerId = ${player.id} AND materialId = ${SkyConstants.FIREBALL.METEORIC_IRON_MATERIAL_ID}`
		);
		expect(ironRows).toEqual([{ quantity: 1 }]);
	});

	it("claims the share of a grazer once, and never plans the same phenomenon twice", async () => {
		const planned = await Promise.all(Array.from({ length: RACERS }, () => running(SKY_EVENT_TYPES.GRAZER, {
			asteroid: {
				name: "Testum", distanceLunar: 0.5, diameterMeters: 5, hazardous: false, closeApproach: Date.now()
			}
		}).catch(() => false)));
		expect(planned.filter(Boolean)).toHaveLength(1);
		expect(await SkyEvent.count()).toBe(1);

		const grazer = (await SkyEvent.findOne())!;
		const claims = await Promise.all(Array.from({ length: RACERS }, () => SkyEvents.claimContribution(grazer.id, new Date())));
		expect(claims.filter(Boolean)).toHaveLength(1);
	});

	it("keeps the share of a grazer for the next run when the pool fails to save", async () => {
		const models = env.crownicles.gameDatabase.sequelize.models;
		const GlobalBlessing = models.GlobalBlessing as ModelStatic<GlobalBlessingType>;
		await GlobalBlessing.update({
			poolAmount: 0, poolThreshold: 10_000, activeBlessingType: 0, lastBlessingTriggeredAt: null
		}, { where: { id: 1 } });
		const manager = loadProductionModule<BlessingModule>("core/blessings/BlessingManager").BlessingManager.getInstance();
		await manager.reload();
		await running(SKY_EVENT_TYPES.GRAZER, {
			asteroid: {
				name: "Testum", distanceLunar: 1, diameterMeters: 5, hazardous: false, closeApproach: Date.now() - 1000
			}
		});
		const feed = loadProductionModule<SkyRefreshModule>("core/sky/SkyRefresh").feedPoolWithGrazers;
		const save = vi.spyOn(GlobalBlessing.prototype, "save").mockRejectedValueOnce(new Error("database lost"));

		await expect(feed(new Date())).rejects.toThrow("database lost");
		expect((await SkyEvent.findOne())!.contributedAt).toBeNull();
		expect(manager.getPoolAmount()).toBe(0);

		save.mockRestore();
		await feed(new Date());
		await feed(new Date());
		expect((await SkyEvent.findOne())!.contributedAt).not.toBeNull();
		const share = 10_000 * SkyConstants.GRAZER.POOL_SHARE.MIN;
		expect(manager.getPoolAmount()).toBe(share);
		expect((await GlobalBlessing.findByPk(1))!.poolAmount).toBe(share);
	});
});
