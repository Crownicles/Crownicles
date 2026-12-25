import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import SkyObserveCommand from "../../../src/commands/player/SkyObserveCommand";
import { PlayerBadgesManager } from "../../../src/core/database/game/models/PlayerBadges";
import { PetEntities } from "../../../src/core/database/game/models/PetEntity";
import { PetExpeditions } from "../../../src/core/database/game/models/PetExpedition";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { MapLinkDataController } from "../../../src/data/MapLink";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandSkyObservePacketRes } from "../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import {
	AURORA_BANDS, SKY_EVENT_TYPES, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";
import { QuestConstants } from "../../../../Lib/src/constants/QuestConstants";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { SPECIAL_ITEMS } from "../../../../Lib/src/types/SpecialItem";
import { Badge } from "../../../../Lib/src/types/Badge";
import {
	createTestPlayer, packetOf, packetsOf, TestPlayer
} from "../smallEvents/SmallEventHarness";
import {
	mockSkyMemory, SkyMemory
} from "./SkyMemory";
import { Players } from "../../../src/core/database/game/models/Player";
import { CommandUtils } from "../../../src/core/utils/CommandUtils";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";

vi.mock("../../../../Lib/src/logs/CrowniclesLogger", () => ({
	CrowniclesLogger: {
		info: vi.fn(), error: vi.fn(), errorWithObj: vi.fn(), warn: vi.fn(), debug: vi.fn()
	}
}));

// The handler the command registers, which checks its requirements before running
const registered = vi.hoisted(() => ({ handler: null as unknown }));

vi.mock("../../../src/app", () => ({
	crowniclesInstance: {
		packetListener: {
			addPacketListener: (_packet: unknown, handler: unknown): void => {
				registered.handler = handler;
			}
		},
		logsDatabase: {}
	}
}));

// The row the lock reads again, when it differs from the one of the command
const locked = vi.hoisted(() => ({
	player: null as unknown, additionalKeys: [] as { id: number }[][]
}));

vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", () => ({
	withLockedPlayerAndMissionsSafe: (
		player: unknown, _context: string, body: (lockedPlayer: unknown) => Promise<void>, additionalKeys: { id: number }[]
	): Promise<void> => {
		locked.additionalKeys.push(additionalKeys);
		return body(locked.player ?? player);
	}
}));

// A night of the game, with the Moon nearly full, far enough from a change of phase for any time zone
const NOW = new Date(2027, 0, 19, 22, 0);

const HOUR = 3_600_000;

const asteroid = (overrides: object = {}): object => ({
	asteroid: {
		name: "Velorine", distanceLunar: 3, diameterMeters: 30, hazardous: false, closeApproach: NOW.getTime(), ...overrides
	}
});

describe("observing the sky", () => {
	let memory: SkyMemory;
	let player: TestPlayer;
	let badge: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		locked.player = null;
		locked.additionalKeys = [];
		memory = mockSkyMemory();
		player = createTestPlayer({ money: 0 });
		memory.items.add(`${player.id}:${SPECIAL_ITEMS.TELESCOPE}`);
		badge = vi.spyOn(PlayerBadgesManager, "addBadge").mockResolvedValue(true);
		vi.spyOn(LogsReadRequests, "getLastSmallEventDate").mockResolvedValue(null);
		vi.spyOn(PetExpeditions, "getActiveExpeditionForPlayer").mockResolvedValue(null);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	async function observe(): Promise<{ response: CrowniclesPacket[]; res: CommandSkyObservePacketRes }> {
		const response: CrowniclesPacket[] = [];
		await new SkyObserveCommand().execute(response, player as never, {} as never);
		return {
			response, res: packetOf(response, CommandSkyObservePacketRes)
		};
	}

	it("tells a player without telescope nothing", async () => {
		memory.items.clear();
		memory.add(SKY_EVENT_TYPES.RENDEZVOUS, asteroid());
		const { res } = await observe();
		expect(res.hasTelescope).toBe(false);
		expect(res.observation).toBeUndefined();
		expect(memory.observations).toEqual([]);
	});

	it("works at the end of a trip, while the choice of the destination is pending", async () => {
		memory.add(SKY_EVENT_TYPES.RENDEZVOUS, asteroid());
		vi.spyOn(Players, "getByKeycloakId").mockResolvedValue(player as never);
		vi.spyOn(CommandUtils, "verifyCommandRequirements").mockResolvedValue(true);
		BlockingUtils.blockPlayer(player.keycloakId, BlockingConstants.REASONS.CHOOSE_DESTINATION);
		const response: CrowniclesPacket[] = [];
		try {
			const handler = registered.handler as (response: CrowniclesPacket[], context: object, packet: object) => Promise<void>;
			await handler(response, { keycloakId: player.keycloakId }, {});
		}
		finally {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.CHOOSE_DESTINATION);
		}
		expect(packetOf(response, CommandSkyObservePacketRes).observation).toBeDefined();
	});

	it("tells the true Moon and hour when nothing is new in the sky", async () => {
		const { res } = await observe();
		expect(res).toMatchObject({
			hasTelescope: true, moonPhase: "waxingGibbous", isNight: true
		});
		expect(res.observation).toBeUndefined();
		expect(res.nextRendezvous).toBeUndefined();
	});

	it("rewards each event once, the hazardous asteroids twice as much", async () => {
		memory.add(SKY_EVENT_TYPES.RENDEZVOUS, asteroid({ hazardous: true }));
		const { res } = await observe();
		const base = SkyConstants.OBSERVATION_REWARDS[SKY_EVENT_TYPES.RENDEZVOUS];
		expect(res.observation?.reward).toEqual({
			money: base.money * 2, experience: base.experience * 2
		});

		// The meeting was already done: the asteroid and the hazardous steps complete together
		const steps = QuestConstants.SKY_NOTEBOOK.STEP_REWARDS;
		expect(res.observation?.questReward?.money).toBe(steps.observeAsteroid.money + steps.observeHazardous.money);
		const money = player.money;

		const again = await observe();
		expect(again.res.observation).toBeUndefined();
		expect(player.money).toBe(money);
		expect(memory.observations).toHaveLength(1);
	});

	it("credits an observation made ahead once the previous steps are done, with the badge at the end", async () => {
		const window = {
			start: new Date(NOW.getTime() - HOUR), end: new Date(NOW.getTime() + HOUR)
		};
		for (const type of [SKY_EVENT_TYPES.GRAZER, SKY_EVENT_TYPES.ECLIPSE, SKY_EVENT_TYPES.FULL_MOON]) {
			const event = memory.add(type, type === SKY_EVENT_TYPES.GRAZER ? asteroid({ hazardous: true }) : {}, window);
			memory.observations.push({
				playerId: player.id, skyEventId: event.id, eventType: event.type, hazardous: event.isHazardous()
			});
		}
		memory.observations.push({
			playerId: player.id, skyEventId: 90, eventType: SKY_EVENT_TYPES.FIREBALL, hazardous: false
		});
		memory.add(SKY_EVENT_TYPES.AURORA, {
			kp: 9, band: AURORA_BANDS.CONTINENT
		}, window);
		player.mapLinkId = MapLinkDataController.instance.getLinksOfMainContinent()[0].id;

		const { response, res } = await observe();
		expect(res.observation?.questReward?.badge).toBe(Badge.SKY_OBSERVER);
		expect(badge).toHaveBeenCalledWith(player.id, Badge.SKY_OBSERVER);
		expect(packetOf(response, QuestUpdatedPacket)).toMatchObject({
			quest: { stepsDone: 8 }, update: "completed"
		});
	});

	it("observes the rarest of the running events first", async () => {
		for (const [type, payload] of [
			[SKY_EVENT_TYPES.FULL_MOON, { peak: NOW.getTime() }],
			[SKY_EVENT_TYPES.RENDEZVOUS, asteroid()],
			[SKY_EVENT_TYPES.ECLIPSE, {
				body: "moon", kind: "total", peak: NOW.getTime()
			}]
		] as const) {
			memory.add(type, payload);
		}
		const seen = [];
		for (let i = 0; i < 3; i++) {
			seen.push((await observe()).res.observation?.event.details.type);
		}
		expect(seen).toEqual([SKY_EVENT_TYPES.ECLIPSE, SKY_EVENT_TYPES.RENDEZVOUS, SKY_EVENT_TYPES.FULL_MOON]);
	});

	it("observes the rarest running event first, an aurora only from its zone", async () => {
		memory.add(SKY_EVENT_TYPES.FULL_MOON, { peak: NOW.getTime() });
		memory.add(SKY_EVENT_TYPES.AURORA, {
			kp: 9, band: AURORA_BANDS.CONTINENT
		});
		player.mapLinkId = 0;
		expect((await observe()).res.observation?.event.details.type).toBe(SKY_EVENT_TYPES.FULL_MOON);
		player.mapLinkId = MapLinkDataController.instance.getLinksOfMainContinent()[0].id;
		expect((await observe()).res.observation?.event.details.type).toBe(SKY_EVENT_TYPES.AURORA);
	});

	it("judges the zone of an aurora from the road the player is on once locked", async () => {
		memory.add(SKY_EVENT_TYPES.AURORA, {
			kp: 9, band: AURORA_BANDS.CONTINENT
		});
		player.mapLinkId = MapLinkDataController.instance.getLinksOfMainContinent()[0].id;

		// A report moved the player off the continent before the lock was taken
		locked.player = {
			...player, mapLinkId: 0
		};
		expect((await observe()).res.observation).toBeUndefined();
		expect(memory.observations).toEqual([]);
	});

	describe("the pet watching an aurora", () => {
		type TestPet = {
			id: number; iridescent: boolean; save: ReturnType<typeof vi.fn>; getLoveLevelNumber: () => number; getBasicInfo: () => object;
		};
		let pet: TestPet;

		beforeEach(() => {
			pet = {
				id: 7,
				iridescent: false,
				save: vi.fn(),
				getLoveLevelNumber: () => PetConstants.LOVE_LEVEL.TRAINED,
				getBasicInfo: () => ({
					petTypeId: 1, petSex: "m", ...pet.iridescent ? { iridescent: true } : {}
				})
			};
			player.petId = pet.id;
			player.mapLinkId = MapLinkDataController.instance.getLinksOfMainContinent()[0].id;
			vi.spyOn(PetEntities, "getById").mockResolvedValue(pet as never);
			memory.add(SKY_EVENT_TYPES.AURORA, {
				kp: 9, band: AURORA_BANDS.CONTINENT
			});
		});

		it("is the one the player has once locked, observed after locking it too", async () => {
			const newPet = {
				...pet, id: 8, iridescent: false, getBasicInfo: () => ({
					petTypeId: 2, petSex: "f"
				})
			};
			vi.spyOn(PetEntities, "getById").mockImplementation(id => Promise.resolve((id === newPet.id ? newPet : pet) as never));
			vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);

			// The shelter gave another pet before the lock was taken
			locked.player = {
				...player, petId: newPet.id
			};
			const { res } = await observe();
			expect(res.observation?.auroraPet?.pet.petTypeId).toBe(2);
			expect(memory.observations).toHaveLength(1);
			expect(locked.additionalKeys.map(keys => keys.map(key => key.id))).toEqual([[pet.id], [newPet.id]]);
		});

		it("keeps its colors with a greater chance when attached to its master", async () => {
			const chance = vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(true);
			const { res } = await observe();
			expect(chance).toHaveBeenCalledWith(SkyConstants.AURORA.IRIDESCENCE_CHANCE.ATTACHED);
			expect(res.observation?.auroraPet).toEqual({
				pet: {
					petTypeId: 1, petSex: "m", iridescent: true
				}, becameIridescent: true
			});
			expect(pet.save).toHaveBeenCalled();
		});

		it("may see the aurora without keeping its colors", async () => {
			pet.getLoveLevelNumber = (): number => PetConstants.LOVE_LEVEL.TAMED;
			const chance = vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);
			const { res } = await observe();
			expect(chance).toHaveBeenCalledWith(SkyConstants.AURORA.IRIDESCENCE_CHANCE.DEFAULT);
			expect(res.observation?.auroraPet?.becameIridescent).toBe(false);
			expect(pet.save).not.toHaveBeenCalled();
		});

		it("does not change an iridescent pet", async () => {
			pet.iridescent = true;
			expect((await observe()).res.observation?.auroraPet?.becameIridescent).toBe(false);
			expect(pet.save).not.toHaveBeenCalled();
		});

		it("tells that a pet away on expedition missed the lights", async () => {
			vi.spyOn(PetExpeditions, "getActiveExpeditionForPlayer").mockResolvedValue({} as never);
			const chance = vi.spyOn(RandomUtils.crowniclesRandom, "bool");
			expect((await observe()).res.observation?.auroraPet).toEqual({
				pet: {
					petTypeId: 1, petSex: "m"
				}, becameIridescent: false, away: true
			});
			expect(chance).not.toHaveBeenCalled();
			expect(pet.iridescent).toBe(false);
		});

		it("says nothing of an iridescent pet away on expedition, which misses nothing", async () => {
			pet.iridescent = true;
			vi.spyOn(PetExpeditions, "getActiveExpeditionForPlayer").mockResolvedValue({} as never);
			expect((await observe()).res.observation?.auroraPet).toBeUndefined();
		});
	});

	it("recalls the next rendezvous to a player who recently met the astronomer", async () => {
		vi.spyOn(LogsReadRequests, "getLastSmallEventDate").mockResolvedValue(new Date(NOW.getTime() - HOUR));
		memory.add(SKY_EVENT_TYPES.RENDEZVOUS, asteroid(), {
			start: new Date(NOW.getTime() + HOUR), end: new Date(NOW.getTime() + 2 * HOUR)
		});
		const { response, res } = await observe();
		expect(res.nextRendezvous?.startDate).toBe(NOW.getTime() + HOUR);
		expect(packetsOf(response, QuestUpdatedPacket)).toEqual([]);

		vi.spyOn(LogsReadRequests, "getLastSmallEventDate").mockResolvedValue(new Date(NOW.getTime() - 72 * HOUR));
		expect((await observe()).res.nextRendezvous).toBeUndefined();
	});
});
