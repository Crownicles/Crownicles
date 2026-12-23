import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import { Constants } from "../../../Lib/src/constants/Constants";
import type {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import type { ReactionCollectorChooseDestinationReaction } from "../../../Lib/src/packets/interaction/ReactionCollectorChooseDestination";
import {
	CoreTestEnvironment, createNoopLogsDatabase, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { Effect } from "../../../Lib/src/types/Effect";
import { EventTraces } from "../../src/data/events/EventTraces";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { Guild as GuildType } from "../../src/core/database/game/models/Guild";

type LocksModule = typeof import("../../../Lib/src/locks/withLockedEntities");
type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type MissionsInfoModelModule = typeof import("../../src/core/database/game/models/PlayerMissionsInfo");
type DestinationServiceModule = typeof import("../../src/core/report/ReportDestinationService");
type BigEventServiceModule = typeof import("../../src/core/report/ReportBigEventService");
type MapsModule = typeof import("../../src/core/maps/Maps");
type MapCacheModule = typeof import("../../src/core/maps/MapCache");
type MapLinksModule = typeof import("../../src/data/MapLink");
type CitiesModule = typeof import("../../src/data/City");
type TravelTimeModule = typeof import("../../src/core/maps/TravelTime");
type LogsMapLinksModule = typeof import("../../src/core/database/logs/models/LogsMapLinks");
type CollectorsModule = typeof import("../../src/core/utils/ReactionsCollector");
type PacketUtilsModule = typeof import("../../src/core/utils/PacketUtils");
type ReportPacketsModule = typeof import("../../../Lib/src/packets/commands/CommandReportPacket");
type CollectorStopModule = typeof import("../../../Lib/src/packets/interaction/ReactionCollectorStopPacket");
type EventModule = typeof import("../../src/data/BigEvent");
type MaterialModule = typeof import("../../src/core/database/game/models/Material");
type OutcomeModule = typeof import("../../src/data/events/PossibilityOutcome");

const N_CONCURRENT = 20;
const MONEY_DELTA = 10;
const RECEPTION_MAP_ID = 29;
const RECEPTION_MAP_LINK_ID = 75;

/**
 * Race coverage for the `applyLockedOutcomeUnderLock` body in
 * {@link ReportBigEventService.doPossibility}: race N concurrent
 * outcome applications under
 * `withLockedEntities([Player, PlayerMissionsInfo])` and assert that
 * every money delta lands (no lost writes), which mirrors the safety
 * invariant of `#3760` — the bug that motivated wrapping the outcome
 * application in a row-level lock in the first place.
 *
 * Also covers the real destination collector: expiry and explicit choices must persist
 * a valid departure, while duplicate closures must not restart travel.
 * The time gain cases also run the actual locked outcome, including mission resynchronisation.
 */
describe("doPossibility locked outcome race", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let locks: LocksModule;
	let playerMod: PlayerModelModule;
	let missionsInfoMod: MissionsInfoModelModule;

	beforeAll(async () => {
		env = await setupCoreForTests("dopossibilitylock");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		locks = loadProductionModule<LocksModule>("../../Lib/src/locks/withLockedEntities");
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		missionsInfoMod = loadProductionModule<MissionsInfoModelModule>("core/database/game/models/PlayerMissionsInfo");
		const { MapCache } = loadProductionModule<MapCacheModule>("core/maps/MapCache");
		const { LogsMapLinks } = loadProductionModule<LogsMapLinksModule>("core/database/logs/models/LogsMapLinks");
		const loggedLinks = vi.spyOn(LogsMapLinks, "findAll").mockResolvedValue([]);
		try {
			await MapCache.init();
		}
		finally {
			loggedLinks.mockRestore();
		}
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await env.crownicles.gameDatabase.sequelize.models.MissionSlot.destroy({ truncate: true, force: true });
			await env.crownicles.gameDatabase.sequelize.models.InventorySlot.destroy({ truncate: true, force: true });
			await PlayerMissionsInfo.destroy({ truncate: true, force: true });
			await Player.destroy({ truncate: true, force: true });
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await pinInertDailyMission(env);
	});

	it.each([
		{ mode: "destination", resolution: "timeout" },
		{ mode: "ordinary", resolution: "timeout" },
		{ mode: "destination", resolution: "selection" },
		{ mode: "ordinary", resolution: "selection" }
	])("persists a valid $mode journey after $resolution", async ({ mode, resolution }) => {
		const { Maps } = loadProductionModule<MapsModule>("core/maps/Maps");
		const { MapLinkDataController } = loadProductionModule<MapLinksModule>("data/MapLink");
		const { CityDataController } = loadProductionModule<CitiesModule>("data/City");
		const ordinaryLink = MapLinkDataController.instance.getAll().find(link => {
			const candidate = Player.build({ mapLinkId: link.id });
			return candidate.getDestinationId() !== RECEPTION_MAP_ID
				&& !CityDataController.instance.getCityByMapId(link.endMap)
				&& !Maps.isOnPveIsland(candidate)
				&& Maps.getNextPlayerAvailableMaps(candidate).length > 1;
		});
		expect(ordinaryLink).toBeDefined();
		const player = await Player.create({
			keycloakId: `destination-${mode}-${resolution}`,
			mapLinkId: mode === "ordinary" ? ordinaryLink!.id : RECEPTION_MAP_LINK_ID,
			startTravelDate: new Date(),
			effectId: "no_effect",
			effectEndDate: new Date(0)
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		const { chooseDestination } = loadProductionModule<DestinationServiceModule>("core/report/ReportDestinationService");
		const { TravelTime } = loadProductionModule<TravelTimeModule>("core/maps/TravelTime");
		const { ReactionCollectorController } = loadProductionModule<CollectorsModule>("core/utils/ReactionsCollector");
		const { PacketUtils } = loadProductionModule<PacketUtilsModule>("core/utils/PacketUtils");
		const { CommandReportChooseDestinationRes } = loadProductionModule<ReportPacketsModule>("../../Lib/src/packets/commands/CommandReportPacket");
		const { ReactionCollectorStopPacket, REACTION_COLLECTOR_STOP_REASONS } = loadProductionModule<CollectorStopModule>("../../Lib/src/packets/interaction/ReactionCollectorStopPacket");
		const availableMaps = Maps.getNextPlayerAvailableMaps(player);
		const originMapId = player.getDestinationId();
		const selectedMapId = availableMaps[availableMaps.length - 1];
		const context: PacketContext = {
			frontEndOrigin: "test",
			frontEndSubOrigin: "test",
			keycloakId: player.keycloakId,
			webSocket: {}
		};
		const now = new Date();
		now.setMilliseconds(0);
		const clock = vi.spyOn(Date, "now").mockReturnValue(now.valueOf());
		const timers = vi.spyOn(globalThis, "setTimeout");
		const sentPackets = vi.spyOn(PacketUtils, "sendPackets").mockImplementation(() => undefined);
		try {
			const response: CrowniclesPacket[] = [];
			await locks.withLockedEntities([
				playerMod.Player.lockKey(player.id),
				missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
			] as const, async ([lockedPlayer]) => {
				await chooseDestination(context, lockedPlayer, null, response, { allowStayInCity: false });
			});
			const initialCollector = ReactionCollectorController.getCollectorsOfPlayer(player.keycloakId)[0];
			expect(initialCollector).toBeDefined();
			const timer = timers.mock.calls.find(([, delay]) => delay === Constants.MESSAGES.COLLECTOR_TIME);
			expect(timer).toBeDefined();
			if (!timer) {
				throw new Error("Expected the destination collector timeout");
			}
			if (resolution === "timeout") {
				clock.mockReturnValue(now.valueOf() + Constants.MESSAGES.COLLECTOR_TIME);
				await timer[0]();
			}
			else {
				const destinationCollector = ReactionCollectorController.getCollectorsOfPlayer(player.keycloakId)[0];
				const destinationIndex = destinationCollector.creationPacket.reactions.findIndex(reaction => (reaction.data as ReactionCollectorChooseDestinationReaction).mapId === selectedMapId);
				expect(destinationIndex).toBeGreaterThanOrEqual(0);
				await destinationCollector.react(player.keycloakId, destinationIndex, response);
			}

			const packets = resolution === "timeout" ? sentPackets.mock.calls.flatMap(([, packets]) => packets) : response;
			const destination = packets.find(packet => packet instanceof CommandReportChooseDestinationRes);
			const stopped = packets.find(packet => packet instanceof ReactionCollectorStopPacket);
			const fresh = await Player.findByPk(player.id);
			expect(fresh!.getDestinationId()).not.toBe(originMapId);
			expect(availableMaps).toContain(fresh!.getDestinationId());
			expect(fresh!.getPreviousMapId()).toBe(originMapId);
			expect(destination).toBeDefined();
			expect(stopped?.reason).toBe(resolution === "timeout" ? REACTION_COLLECTOR_STOP_REASONS.EXPIRED : REACTION_COLLECTOR_STOP_REASONS.RESOLVED);
			expect(destination?.mapId).toBe(fresh!.getDestinationId());
			const departureTime = now.valueOf() + (resolution === "timeout" ? Constants.MESSAGES.COLLECTOR_TIME : 0);
			expect(fresh!.startTravelDate.valueOf()).toBe(departureTime);
			expect(Maps.isArrived(fresh!, new Date(departureTime))).toBe(false);
			expect((await TravelTime.getTravelData(fresh!, new Date(departureTime))).nextSmallEventTime).toBeGreaterThan(departureTime);
			expect(ReactionCollectorController.getCollectorsOfPlayer(player.keycloakId)).toHaveLength(0);
			if (resolution === "selection") {
				expect(destination?.mapId).toBe(selectedMapId);
			}
			await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () => initialCollector.end([])));
			if (resolution === "timeout") {
				await timer[0]();
				expect(sentPackets).toHaveBeenCalledTimes(1);
			}
			expect((await Player.findByPk(player.id))!.toJSON()).toEqual(fresh!.toJSON());
		}
		finally {
			for (const collector of ReactionCollectorController.getCollectorsOfPlayer(player.keycloakId)) {
				collector.discardUnpublished();
			}
			sentPackets.mockRestore();
			timers.mockRestore();
			clock.mockRestore();
		}
	});

	async function createTraveller(keycloakId: string): Promise<PlayerType> {
		const player = await Player.create({
			keycloakId,
			karma: 0,
			level: 50,
			health: 50,
			effectId: Effect.NO_EFFECT.id,
			mapLinkId: 1
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		for (const itemCategory of [ItemCategory.WEAPON, ItemCategory.ARMOR, ItemCategory.POTION, ItemCategory.OBJECT]) {
			await env.crownicles.gameDatabase.sequelize.models.InventorySlot.create({
				playerId: player.id, slot: 0, itemCategory, itemId: 0, itemLevel: 1
			});
		}
		return player;
	}

	async function playOutcome(player: PlayerType, eventId: number, possibilityName: string, id: string): Promise<CrowniclesPacket[]> {
		const { BigEventDataController } = loadProductionModule<EventModule>("data/BigEvent");
		const event = BigEventDataController.instance.getById(eventId);
		const possibility = (await event?.getPossibilities(player))?.find(([name]) => name === possibilityName);
		const outcome = event?.getOutcome(possibilityName, id);
		if (!event || !possibility || !outcome) {
			throw new Error(`Missing outcome ${eventId}.${possibilityName}.${id}`);
		}
		const response: CrowniclesPacket[] = [];
		await loadProductionModule<BigEventServiceModule>("core/report/ReportBigEventService").applyOutcomeUnderLocks(player, {
			event, possibility, randomOutcome: [id, outcome], time: 60, eventStartDate: new Date(), traces: EventTraces.NONE
		}, { frontEndOrigin: "test", frontEndSubOrigin: "test" }, response);
		await player.reload();
		return response;
	}

	it("keeps the level but not the level-up heal after a lethal blow", async () => {
		const player = await createTraveller("lethal-level");
		await player.update({ level: 49, health: 5 });
		await player.update({ experience: player.getExperienceNeededToLevelUp() - 1 });
		const response = await playOutcome(player, 97, "strike", "1");
		expect(player).toMatchObject({ level: 50, health: 0, effectId: Effect.DEAD.id, deathEffectId: Effect.CONFOUNDED.id });
		expect(response).toContainEqual(expect.objectContaining({ level: 50, healthRestored: false }));
		expect(response).toContainEqual(expect.objectContaining({ eventId: 97, health: -5, score: 0 }));
	});

	it("reports no money lost or life gained at an empty purse and full health", async () => {
		const player = await createTraveller("empty-purse");
		await player.update({ health: player.getMaxHealth(), money: 0, mapLinkId: 3 });
		const response = await playOutcome(player, 22, "buy", "0");
		expect(player.money).toBe(0);
		expect(response).toContainEqual(expect.objectContaining({ eventId: 22, money: 0, health: 0 }));
	});

	it("reports no gains at the injury cap and full energy", async () => {
		const player = await createTraveller("capped-heal");
		const health = Math.floor(player.getMaxHealth() / 2);
		await player.update({
			health, mapLinkId: 3, fightPointsLost: 0, affectionId: Effect.INJURED.id, affectionStartDate: new Date(Date.now() - 60000),
			affectionEndDate: new Date(Date.now() + 3600000), affectionLastsUntilTrigger: true
		});
		const response = await playOutcome(player, 66, "hints", "1");
		expect(player.getHealth()).toBe(health);
		expect(response).toContainEqual(expect.objectContaining({ eventId: 66, health: 0, energy: 0 }));
	});

	it("rejects a bed used after the outcome was drawn", async () => {
		const player = await createTraveller("stale-bed");
		await Player.update({ lastBedUsedAt: new Date(), mapLinkId: 3 }, { where: { id: player.id } });
		const response = await playOutcome(player, 13, "goInn", "0");
		const { CommandReportBigEventResultRes } = loadProductionModule<ReportPacketsModule>("../../Lib/src/packets/commands/CommandReportPacket");
		expect(response.some(packet => packet instanceof CommandReportBigEventResultRes)).toBe(false);
		expect(response.length).toBeGreaterThan(0);
		expect(player).toMatchObject({ health: 50, effectId: Effect.NO_EFFECT.id });
	});

	it("only rewards one of two consumers of the last leather", async () => {
		const player = await createTraveller("last-leather");
		const { Materials } = loadProductionModule<MaterialModule>("core/database/game/models/Material");
		const { applyPossibilityOutcome } = loadProductionModule<OutcomeModule>("data/events/PossibilityOutcome");
		const { BigEventDataController } = loadProductionModule<EventModule>("data/BigEvent");
		const outcome = BigEventDataController.instance.getById(62)?.getOutcome("searchPatures", "12");
		if (!outcome) {
			throw new Error("Missing event 62.searchPatures.12");
		}
		await Materials.giveMaterial(player.id, 29, 1);
		const consume = () => locks.withLockedEntities([
			playerMod.Player.lockKey(player.id),
			missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
		] as const, ([locked]) => applyPossibilityOutcome({
			eventId: 62, possibilityName: "searchPatures", outcome: ["12", outcome], time: 60
		}, locked, { frontEndOrigin: "test", frontEndSubOrigin: "test" }, []));
		const results = await Promise.allSettled([consume(), consume()]);
		expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
		expect(results.find(result => result.status === "rejected")?.reason.message).toContain("no longer owns the materials");
		await player.reload();
		expect(player.karma).toBe(3);
		expect((await Materials.getPlayerMaterials(player.id)).some(material => material.quantity > 0)).toBe(false);
	});

	it("keeps the food every member of a guild brings back at the same time", async () => {
		const Guild = env.crownicles.gameDatabase.sequelize.models.Guild as ModelStatic<GuildType>;
		const members = await Promise.all(Array.from({ length: 5 }, (_value, index) => createTraveller(`butcher-${index}`)));
		const guild = await Guild.create({
			name: "butchers", chiefId: members[0].id, carnivorousFood: 0
		});
		await Promise.all(members.map(member => member.update({ guildId: guild.id })));
		const { BigEventDataController } = loadProductionModule<EventModule>("data/BigEvent");
		const { applyOutcomeUnderLocks } = loadProductionModule<ReportModule>("core/report/ReportBigEventService");
		const event = BigEventDataController.instance.getById(19);
		const possibility = (await event?.getPossibilities(members[0]))?.find(([name]) => name === "butch");
		const giveFood = event?.getOutcome("butch", "2")?.giveFood;
		if (!event || !possibility || !giveFood) {
			throw new Error("Missing food of the outcome 19.butch.2");
		}

		// Without the strong attack the outcome asks for: only the storage is raced here
		await runAllOrThrow(members.map(member => applyOutcomeUnderLocks(member, {
			event, possibility, randomOutcome: ["2", { giveFood }], time: 60, eventStartDate: new Date(), traces: EventTraces.NONE
		}, { frontEndOrigin: "test", frontEndSubOrigin: "test" }, [])));

		await guild.reload();
		expect(guild.carnivorousFood).toBe(members.length * giveFood.quantity);
	});

	it.each([true, false])("logs karma and the expired affection only if the outcome commits (commit=%s)", async commit => {
		const logs: string[] = [];
		env.crownicles.setLogsDatabaseForTests(createNoopLogsDatabase(method => logs.push(method)));
		const player = await createTraveller("expired-affection");
		await player.update({
			mapLinkId: 3, affectionId: Effect.HURT.id, affectionStartDate: new Date(Date.now() - 3600000),
			affectionEndDate: new Date(Date.now() - 1000), affectionLastsUntilTrigger: false
		});
		const execution = locks.withLockedEntities([
			playerMod.Player.lockKey(player.id),
			missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
		] as const, async () => {
			await playOutcome(player, 66, "hints", "1");
			expect(logs).not.toContain("logKarmaChange");
			expect(logs).not.toContain("logAlterationEnd");
			if (!commit) {
				throw new Error("rollback outcome");
			}
		});
		if (commit) {
			await execution;
		}
		else {
			await expect(execution).rejects.toThrow("rollback outcome");
		}
		await player.reload();
		expect(player.karma).toBe(commit ? 1 : 0);
		expect(player.affectionId).toBe(commit ? Effect.NO_EFFECT.id : Effect.HURT.id);
		for (const method of ["logKarmaChange", "logAlterationEnd", "logHealthChange"]) {
			expect(logs.filter(log => log === method)).toHaveLength(commit ? 1 : 0);
		}
	});

	it.each([true, false])("persists the time gain and publishes its trace only on commit (commit=%s)", async commit => {
		const logs: string[] = [];
		env.crownicles.setLogsDatabaseForTests(createNoopLogsDatabase(method => logs.push(method)));
		const report = loadProductionModule<BigEventServiceModule>("core/report/ReportBigEventService");
		const { BigEventDataController } = loadProductionModule<EventModule>("data/BigEvent");
		const player = await createTraveller("time-gain");
		const event = BigEventDataController.instance.getById(64);
		const possibility = (await event?.getPossibilities(player))?.find(([name]) => name === "accept");
		if (!event || !possibility) {
			throw new Error("Missing event 64.accept");
		}
		const response: CrowniclesPacket[] = [];
		const execution = locks.withLockedEntities([
			playerMod.Player.lockKey(player.id),
			missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
		] as const, async () => {
			await report.applyOutcomeUnderLocks(player, {
				event,
				possibility,
				randomOutcome: ["2", possibility[1].outcomes["2"]],
				time: 60,
				eventStartDate: new Date(),
				traces: EventTraces.NONE
			}, { frontEndOrigin: "test", frontEndSubOrigin: "test" }, response);
			expect(response).toHaveLength(0);
			expect(logs).not.toContain("logBigEvent");
			if (!commit) {
				throw new Error("rollback outcome");
			}
		});
		if (commit) {
			await execution;
		}
		else {
			await expect(execution).rejects.toThrow("rollback outcome");
		}
		await player.reload();
		expect(player.pendingTimeGain).toBe(commit ? "64.accept.2" : null);
		expect(player.mapLinkId).toBe(commit ? 84 : 1);
		expect(response.length > 0).toBe(commit);
		expect(logs.filter(method => method === "logBigEvent")).toHaveLength(commit ? 1 : 0);
	});

	it(`serialises ${N_CONCURRENT} concurrent outcome applications — money is exact`, async () => {
		const player = await Player.create({
			keycloakId: "race-do-possibility-money",
			money: 0
		});
		// Pre-create the missions-info row so the lock body does not
		// race an INSERT, exactly as `doPossibility` does via
		// `PlayerMissionsInfos.getOfPlayer` before entering the lock.
		await PlayerMissionsInfo.create({ playerId: player.id });

		await runAllOrThrow(
			Array.from({ length: N_CONCURRENT }, () => locks.withLockedEntities(
				[
					playerMod.Player.lockKey(player.id),
					missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
				] as const,
				async ([lockedPlayer]) => {
					lockedPlayer.money += MONEY_DELTA;
					lockedPlayer.nextEvent = null;
					await lockedPlayer.save();
				}
			))
		);

		const fresh = await Player.findByPk(player.id);
		expect(fresh).toBeTruthy();
		expect(fresh!.money).toBe(N_CONCURRENT * MONEY_DELTA);
		expect(fresh!.nextEvent).toBeNull();
	});
});
