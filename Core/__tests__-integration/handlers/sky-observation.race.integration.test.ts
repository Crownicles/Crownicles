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
type SkySourcesModule = typeof import("../../src/core/sky/SkySources");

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
			`SELECT quantity FROM material WHERE playerId = ${player.id} AND materialId = ${SkyConstants.FIREBALL.IRON_MATERIAL_ID}`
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

	it("watches the aurora with the pet the player has now, changed since the command started", async () => {
		const player = await createAstronomer(true);
		const newPet = await PetEntity.create({
			typeId: 2, sex: "f", lovePoints: PetConstants.MAX_LOVE_POINTS
		});
		await running(SKY_EVENT_TYPES.AURORA, {
			kp: 9, band: AURORA_BANDS.CONTINENT
		});

		// The command still holds the player as they were before the shelter gave them another pet
		await Player.update({ petId: newPet.id }, { where: { id: player.id } });
		const response: CrowniclesPacket[] = [];
		await observeCommand.execute(response, player, {} as never);

		const [observation] = observations(response) as { auroraPet?: { pet: { petTypeId: number } } }[];
		expect(observation.auroraPet?.pet.petTypeId).toBe(2);
		expect(await Observation.count({ where: { playerId: player.id } })).toBe(1);
	});

	it("plans the day objects and the nights together, a failed night being planned at the next run", async () => {
		const now = new Date(2026, 11, 22, 12, 0);
		const sources = loadProductionModule<SkySourcesModule>("core/sky/SkySources");
		const week = Array.from({ length: 8 }, (_unused, index) => ({
			designation: `2026 A${index}`, date: new Date(2026, 11, 22 + index, 23, 0), distanceLunar: 10, diameterMeters: 20, hazardous: false
		}));
		const mocks = [
			vi.spyOn(sources, "fetchNeoWsApproaches").mockResolvedValue(week),
			vi.spyOn(sources, "fetchCadGrazers").mockResolvedValue([]),
			vi.spyOn(sources, "fetchFireballs").mockResolvedValue([]),
			vi.spyOn(sources, "fetchNoaaKp").mockResolvedValue([]),
			vi.spyOn(sources, "fetchDonkiForecasts").mockResolvedValue([])
		];
		const planIfAbsent = SkyEvents.planIfAbsent.bind(SkyEvents);
		let failing = true;
		const plan = vi.spyOn(SkyEvents, "planIfAbsent").mockImplementation(event => {
			if (failing && event.externalId.startsWith("2026-12-24@")) {
				failing = false;
				return Promise.reject(new Error("database lost"));
			}
			return planIfAbsent(event);
		});
		const { SkyRefresh } = loadProductionModule<SkyRefreshModule>("core/sky/SkyRefresh");
		const countOf = (type: string): Promise<number> => SkyEvent.count({ where: { type } });

		try {
			await SkyRefresh.run(now);
			expect(failing).toBe(false);
			expect(await countOf(SKY_EVENT_TYPES.DAY_OBJECT)).toBe(0);
			expect(await countOf(SKY_EVENT_TYPES.RENDEZVOUS)).toBe(0);

			await SkyRefresh.run(now);
			expect(await countOf(SKY_EVENT_TYPES.DAY_OBJECT)).toBe(SkyConstants.CALENDAR_DAYS);
			expect(await countOf(SKY_EVENT_TYPES.RENDEZVOUS)).toBe(SkyConstants.CALENDAR_DAYS - 1);
		}
		finally {
			plan.mockRestore();
			mocks.forEach(mock => mock.mockRestore());
		}
	});

	describe("the blessing pool", () => {
		const THRESHOLD = 10_000;
		const SHARE = THRESHOLD * SkyConstants.GRAZER.POOL_SHARE.MIN;
		const OFFERING = 500;
		let GlobalBlessing: ModelStatic<GlobalBlessingType>;
		let manager: InstanceType<BlessingModule["BlessingManager"]>;
		let feed: SkyRefreshModule["feedPoolWithGrazers"];

		beforeEach(async () => {
			GlobalBlessing = env.crownicles.gameDatabase.sequelize.models.GlobalBlessing as ModelStatic<GlobalBlessingType>;
			await GlobalBlessing.update({
				poolAmount: 0, poolThreshold: THRESHOLD, poolStartedAt: new Date(), activeBlessingType: 0, blessingEndAt: null, lastBlessingTriggeredAt: null
			}, { where: { id: 1 } });
			manager = loadProductionModule<BlessingModule>("core/blessings/BlessingManager").BlessingManager.getInstance();

			// The contributions are read again from the logs, replaced by a no-op database here
			Object.assign(manager, {
				committedContributions: new Map(), rebuildContributionsTracker: () => Promise.resolve()
			});
			await manager.init();
			feed = loadProductionModule<SkyRefreshModule>("core/sky/SkyRefresh").feedPoolWithGrazers;
		});

		async function grazerJustPassed(): Promise<void> {
			await running(SKY_EVENT_TYPES.GRAZER, {
				asteroid: {
					name: "Testum", distanceLunar: 1, diameterMeters: 5, hazardous: false, closeApproach: Date.now() - 1000
				}
			});
		}

		async function expectPool(amount: number): Promise<void> {
			expect(manager.getPoolAmount()).toBe(amount);
			expect((await GlobalBlessing.findByPk(1))!.poolAmount).toBe(amount);
		}

		it("keeps the share of a grazer for the next run when the pool fails to save", async () => {
			await grazerJustPassed();
			const save = vi.spyOn(GlobalBlessing.prototype, "save").mockRejectedValueOnce(new Error("database lost"));

			await expect(feed(new Date())).rejects.toThrow("database lost");
			save.mockRestore();
			expect((await SkyEvent.findOne())!.contributedAt).toBeNull();
			await expectPool(0);

			await feed(new Date());
			await feed(new Date());
			expect((await SkyEvent.findOne())!.contributedAt).not.toBeNull();
			await expectPool(SHARE);
		});

		it("never counts the share of a grazer twice, an offering made while its first try is rolled back", async () => {
			await grazerJustPassed();
			let startOffering = (): void => undefined;

			// Registered here so that the offering does not run inside the transaction of the grazer
			const offering = new Promise<void>(resolve => {
				startOffering = resolve;
			}).then(() => manager.contribute({
				amount: OFFERING, contributor: "patron"
			}));
			const save = vi.spyOn(GlobalBlessing.prototype, "save").mockImplementationOnce(async () => {
				startOffering();
				await new Promise(resolve => {
					setTimeout(resolve, 300);
				});
				throw new Error("database lost");
			});

			await expect(feed(new Date())).rejects.toThrow("database lost");
			await offering;
			save.mockRestore();
			await expectPool(OFFERING);

			await feed(new Date());
			await expectPool(OFFERING + SHARE);
		});

		it("adds every offering and the share of the grazer made at the same time", async () => {
			await grazerJustPassed();
			await Promise.all([
				feed(new Date()),
				...Array.from({ length: RACERS }, (_unused, index) => manager.contribute({
					amount: OFFERING, contributor: `patron-${index}`
				}))
			]);
			await expectPool(RACERS * OFFERING + SHARE);
			expect(manager.getTotalContributors()).toBe(RACERS);
		});

		it("keeps the last committed pool when an older change is known to be committed after it", async () => {
			const queryInterface = env.crownicles.gameDatabase.sequelize.getQueryInterface();
			const commitTransaction = queryInterface.commitTransaction.bind(queryInterface);
			let startSecondOffering = (): void => undefined;

			// Registered here so that the second offering does not run inside the transaction of the first one
			const secondOffering = new Promise<void>(resolve => {
				startSecondOffering = resolve;
			}).then(() => manager.contribute({
				amount: OFFERING, contributor: "patron-1"
			}));
			const commit = vi.spyOn(queryInterface, "commitTransaction").mockImplementationOnce(async (...args) => {
				await commitTransaction(...args);
				startSecondOffering();
				await secondOffering;
			});

			try {
				await manager.contribute({
					amount: OFFERING, contributor: "patron-0"
				});
			}
			finally {
				commit.mockRestore();
			}

			await expectPool(2 * OFFERING);
			expect(manager.getTotalContributors()).toBe(2);
		});

		it("adds the offerings of several players paying at the same time, as the altar does", async () => {
			const lock = loadProductionModule<LockModule>("core/utils/withLockedPlayerAndMissionsSafe").withLockedPlayerAndMissionsSafe;
			const pool = GlobalBlessing as unknown as typeof GlobalBlessingType; // The statics of the model are not in ModelStatic
			const patrons = await Promise.all(Array.from({ length: RACERS }, () => createAstronomer()));

			await Promise.all(patrons.map(patron => lock(patron, "race", async lockedPlayer => {
				await SkyEvents.getActive([SKY_EVENT_TYPES.GRAZER], new Date());
				await manager.contribute({
					amount: OFFERING, contributor: lockedPlayer.keycloakId
				});
			}, [pool.lockKey()])));

			await expectPool(RACERS * OFFERING);
			expect(manager.getTotalContributors()).toBe(RACERS);
		});

		it("takes back the offering of a player whose payment is rolled back", async () => {
			const player = await createAstronomer();
			const lock = loadProductionModule<LockModule>("core/utils/withLockedPlayerAndMissionsSafe").withLockedPlayerAndMissionsSafe;

			await expect(lock(player, "race", async () => {
				await manager.contribute({
					amount: OFFERING, contributor: player.keycloakId
				});
				expect(manager.getPoolAmount()).toBe(OFFERING);
				throw new Error("database lost");
			})).rejects.toThrow("database lost");

			await expectPool(0);
			expect(manager.getTotalContributors()).toBe(0);
		});
	});
});
