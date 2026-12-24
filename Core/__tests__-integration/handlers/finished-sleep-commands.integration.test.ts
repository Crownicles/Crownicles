import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { Guild as GuildType } from "../../src/core/database/game/models/Guild";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import type { ReactionCollectorCreationPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ClassConstants } from "../../../Lib/src/constants/ClassConstants";
import { Effect } from "../../../Lib/src/types/Effect";

type JoinBoatModule = typeof import("../../src/commands/player/JoinBoatCommand");
type InventorySlotModule = typeof import("../../src/core/database/game/models/InventorySlot");
type FightModule = typeof import("../../src/commands/player/FightCommand");
type ReactionsCollectorModule = typeof import("../../src/core/utils/ReactionsCollector");
type LogsReadModule = typeof import("../../src/core/database/logs/LogsReadRequests");
type MapCacheModule = typeof import("../../src/core/maps/MapCache");

const MINUTE_MS = 60_000;
const SLEEP_MINUTES = 180;
const ROAD = 1;
const BOAT = 1000;
const ISLAND = 1001;
const HEALTH = 10;

/**
 * Boarding empties the activity slot and a fight reads the affection. A sleep already over when the player types
 * /joinboat or /fight, without any /report since, must still give its health and its cure (#5261)
 */
describe("an alteration over before /report settles it", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let Guild: ModelStatic<GuildType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let boatLinks: number[];

	beforeAll(async () => {
		env = await setupCoreForTests("joinboatsleep");
		const { models } = env.crownicles.gameDatabase.sequelize;
		Player = models.Player as ModelStatic<PlayerType>;
		Guild = models.Guild as ModelStatic<GuildType>;
		PlayerMissionsInfo = models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;

		// The map cache is only filled by the start of the bot, from the logs database stubbed here
		const { MapCache } = loadProductionModule<MapCacheModule>("core/maps/MapCache");
		boatLinks = [BOAT];
		MapCache.boatEntryMapLinks = boatLinks;
		MapCache.entryAndExitBoatMapLinks = boatLinks;
		MapCache.pveIslandMapLinks = [];
		MapCache.continentMapLinks = [ROAD];
		vi.spyOn(loadProductionModule<LogsReadModule>("core/database/logs/LogsReadRequests").LogsReadRequests, "getCountPVEIslandThisWeek").mockResolvedValue(0);
	});

	beforeEach(async () => {
		await pinInertDailyMission(env);
	});

	afterAll(async () => {
		vi.restoreAllMocks();
		await env?.teardown();
	});

	async function createMember(keycloakId: string, guildId: number | null, values: Record<string, unknown>): Promise<PlayerType> {
		const player = await Player.create({
			keycloakId, guildId, level: 50, class: ClassConstants.CLASSES_ID.KNIGHT, health: HEALTH, ...values
		});
		await PlayerMissionsInfo.create({
			playerId: player.id, gems: 100
		});
		return player;
	}

	function finishedDrunkSleep(now: number): Record<string, unknown> {
		return {
			mapLinkId: ROAD,
			startTravelDate: new Date(now - 2 * SLEEP_MINUTES * MINUTE_MS),
			effectId: Effect.SLEEPING.id,
			effectDuration: SLEEP_MINUTES,
			effectEndDate: new Date(now - MINUTE_MS),
			affectionId: Effect.DEAD_DRUNK.id,
			affectionStartDate: new Date(now - SLEEP_MINUTES * MINUTE_MS),
			affectionEndDate: new Date(now + 600 * MINUTE_MS)
		};
	}

	function collectorIn(response: CrowniclesPacket[]): ReactionCollectorCreationPacket {
		const collector = response.find(packet => packet.constructor.name === "ReactionCollectorCreationPacket");
		if (!collector) {
			throw new Error("No confirmation was asked");
		}
		return collector as ReactionCollectorCreationPacket;
	}

	it("gives the health of the night and sobers up a dead drunk player before boarding", async () => {
		const now = Date.now();
		const guild = await Guild.create({
			name: "sailors", chiefId: 1
		});
		await createMember("already-aboard", guild.id, {
			mapLinkId: boatLinks[0], startTravelDate: new Date(now - MINUTE_MS)
		});
		const sleeper = await createMember("sleeper", guild.id, finishedDrunkSleep(now));
		const { default: JoinBoatCommand } = loadProductionModule<JoinBoatModule>("commands/player/JoinBoatCommand");
		const { ReactionCollectorController } = loadProductionModule<ReactionsCollectorModule>("core/utils/ReactionsCollector");

		const offer: CrowniclesPacket[] = [];
		await new JoinBoatCommand().execute(offer, sleeper, {}, {} as PacketContext);
		const collector = collectorIn(offer);
		const response: CrowniclesPacket[] = [];
		await ReactionCollectorController.reactPacket(response, {
			id: collector.id,
			keycloakId: sleeper.keycloakId,
			reactionIndex: collector.reactions.findIndex(reaction => reaction.type === "ReactionCollectorAcceptReaction")
		} as never);

		const aboard = await Player.findByPk(sleeper.id, { rejectOnEmpty: true });
		expect(collector.data.data).not.toMatchObject({ affection: { affectionId: Effect.DEAD_DRUNK.id } });
		expect(response.map(packet => packet.constructor.name)).toContain("CommandJoinBoatAcceptPacketRes");
		expect(boatLinks).toContain(aboard.mapLinkId);
		expect(aboard.effectId).toBe(Effect.NO_EFFECT.id);
		expect(aboard.health).toBeGreaterThan(HEALTH);
		expect(aboard.affectionId).not.toBe(Effect.DEAD_DRUNK.id);
	});

	it("does not send a rested player asleep into a ranked fight", async () => {
		const fighter = await createMember("fighter", null, finishedDrunkSleep(Date.now()));
		const { default: FightCommand } = loadProductionModule<FightModule>("commands/player/FightCommand");

		const offer: CrowniclesPacket[] = [];
		await new FightCommand().execute(offer, fighter, {}, {} as PacketContext);

		expect(collectorIn(offer)).toBeDefined();
		expect(fighter.affectionId).not.toBe(Effect.DEAD_DRUNK.id);
		expect(fighter.health).toBeGreaterThan(HEALTH);
	});

	it("faints on the island confounded even when the affection ran out during the boss fight", async () => {
		const now = Date.now();
		const { MapCache } = loadProductionModule<MapCacheModule>("core/maps/MapCache");
		MapCache.pveIslandMapLinks = [ISLAND];
		const { InventorySlots } = loadProductionModule<InventorySlotModule>("core/database/game/models/InventorySlot");
		const fainted = await createMember("fainted", null, {
			mapLinkId: ISLAND,
			startTravelDate: new Date(now - SLEEP_MINUTES * MINUTE_MS),
			fightPointsLost: 1_000_000,
			affectionId: Effect.STARVING.id,
			affectionStartDate: new Date(now - SLEEP_MINUTES * MINUTE_MS),
			affectionEndDate: new Date(now - MINUTE_MS)
		});

		const response: CrowniclesPacket[] = [];
		const left = await fainted.leavePVEIslandIfNoEnergy(response, await InventorySlots.getPlayerActiveObjects(fainted.id));

		expect(left).toBe(true);
		expect(await Player.findByPk(fainted.id)).toMatchObject({ affectionId: Effect.CONFOUNDED.id });
	});
});
