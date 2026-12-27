import {
	describe, expect, it, vi
} from "vitest";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { MapLocationConstants } from "../../../../Lib/src/constants/MapLocationConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import type { ReactionCollectorChooseDestination } from "../../../../Lib/src/packets/interaction/ReactionCollectorChooseDestination";
import type { Player } from "../../../src/core/database/game/models/Player";
import type { MapLink } from "../../../src/data/MapLink";
import { BlockingUtils } from "../../../src/core/utils/BlockingUtils";
import { ExpeditionConstants } from "../../../../Lib/src/constants/ExpeditionConstants";
import type { Biome } from "../../../../Lib/src/types/Biome";
import { Effect } from "../../../../Lib/src/types/Effect";
import { AffectionEffects } from "../../../../Lib/src/types/AlterationTypes";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { onDestinationChosenUnderLock } from "../../../src/core/alterations/PlayerAlterations";

// Mock Maps so we can control whether the player is on the PvE island
const isOnPveIslandMock = vi.fn();
const getNextPlayerAvailableMapsMock = vi.fn();
const startTravelMock = vi.fn();
vi.mock("../../../src/core/maps/Maps", () => ({
	Maps: {
		isOnPveIsland: (player: Player) => isOnPveIslandMock(player),
		getNextPlayerAvailableMaps: (player: Player) => getNextPlayerAvailableMapsMock(player),
		startTravel: (player: Player, mapLink: MapLink, time: number) => startTravelMock(player, mapLink, time)
	}
}));

vi.mock("../../../src/core/maps/MapCache", () => ({
	MapCache: {
		allPveMapLinks: [12], continentMapLinks: [2]
	}
}));

// Mock CityDataController so canStayInCity does not depend on real city data
const getCityByMapIdMock = vi.fn();
vi.mock("../../../src/data/City", () => ({
	CityDataController: {
		instance: {
			getCityByMapId: (mapId: number) => getCityByMapIdMock(mapId)
		}
	}
}));

const getMapLinkByLocationsMock = vi.fn();
vi.mock("../../../src/data/MapLink", () => ({
	MapLinkDataController: {
		instance: {
			getLinkByLocations: (startMap: number, endMap: number) => getMapLinkByLocationsMock(startMap, endMap)
		}
	}
}));

const getMapLocationByIdMock = vi.fn();
vi.mock("../../../src/data/MapLocation", () => ({
	MapLocationDataController: {
		instance: {
			getById: (mapId: number) => getMapLocationByIdMock(mapId)
		}
	}
}));

vi.mock("../../../src/core/database/game/models/PlayerSmallEvent", () => ({
	PlayerSmallEvents: {
		removeSmallEventsOfPlayer: vi.fn()
	}
}));

vi.mock("../../../src/core/utils/BlockingUtils", () => ({
	BlockingUtils: {
		blockPlayerUntil: vi.fn(),
		unblockPlayer: vi.fn()
	}
}));

vi.mock("../../../src/core/alterations/PlayerAlterations", () => ({
	runUnderAlterationsLock: vi.fn((player: Player, transition: (locked: Player) => Promise<void>) => transition(player)),
	onDestinationChosenUnderLock: vi.fn().mockResolvedValue(undefined)
}));

let capturedEndCallback: ((collector: { getFirstReaction: () => unknown }, response: unknown[]) => Promise<void>) | undefined;
let capturedDestinationCollector: ReactionCollectorChooseDestination | undefined;
vi.mock("../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(collector: ReactionCollectorChooseDestination, _context: unknown, _options: unknown, endCallback: typeof capturedEndCallback) {
			capturedDestinationCollector = collector;
			capturedEndCallback = endCallback;
		}

		block(): this {
			return this;
		}

		build(): this {
			return this;
		}
	}
}));

// Import after mocks so the module under test picks up the mocked deps
const {
	canStayInCity, canAutoChooseDestination, chooseDestination, mustForceStayInCity
} = await import("../../../src/core/report/ReportDestinationService");

const LAST_MAP_LINK = Constants.BEGINNING.LAST_MAP_LINK;

const makePlayer = (mapLinkId: number, destinationId: number): Player =>
	({
		mapLinkId,
		getDestinationId: (): number => destinationId
	} as unknown as Player);

const fakeLink = {} as MapLink;

const cavernLocation = {
	type: "cavern",
	biomes: [ExpeditionConstants.EXPEDITION_LOCATION_TYPES.RUINS]
};

describe("canStayInCity", () => {
	it("is false when staying in city is not allowed", () => {
		getCityByMapIdMock.mockReturnValue({ id: "boug_coton" });
		expect(canStayInCity(makePlayer(10, 6), null, false)).toBe(false);
	});

	it("is false when teleported by a forced link", () => {
		getCityByMapIdMock.mockReturnValue({ id: "boug_coton" });
		expect(canStayInCity(makePlayer(10, 6), fakeLink, true)).toBe(false);
	});

	it("is true when standing on a city map and allowed", () => {
		getCityByMapIdMock.mockReturnValue({ id: "boug_coton" });
		expect(canStayInCity(makePlayer(10, 6), null, true)).toBe(true);
	});

	it("is false when the current map is not a city", () => {
		getCityByMapIdMock.mockReturnValue(undefined);
		expect(canStayInCity(makePlayer(10, 99), null, true)).toBe(false);
	});
});

describe("mustForceStayInCity", () => {
	it("is false when the outcome does not request it", () => {
		getCityByMapIdMock.mockReturnValue({ id: "boug_coton" });
		expect(mustForceStayInCity(makePlayer(10, 6), null, false)).toBe(false);
	});

	it("is false when teleported by a forced link", () => {
		getCityByMapIdMock.mockReturnValue({ id: "boug_coton" });
		expect(mustForceStayInCity(makePlayer(10, 6), fakeLink, true)).toBe(false);
	});

	it("is false when the current map is not a city", () => {
		getCityByMapIdMock.mockReturnValue(undefined);
		expect(mustForceStayInCity(makePlayer(10, 99), null, true)).toBe(false);
	});

	it("is true when requested while standing on a city map and not teleported", () => {
		getCityByMapIdMock.mockReturnValue({ id: "boug_coton" });
		expect(mustForceStayInCity(makePlayer(10, 6), null, true)).toBe(true);
	});
});

describe("canAutoChooseDestination", () => {
	it("is false when the player may stay in the city", () => {
		isOnPveIslandMock.mockReturnValue(false);
		expect(canAutoChooseDestination(makePlayer(10, 6), fakeLink, [1, 2], true)).toBe(false);
	});

	it("auto-chooses when a forced link is set (off PvE island)", () => {
		isOnPveIslandMock.mockReturnValue(false);
		expect(canAutoChooseDestination(makePlayer(10, 6), fakeLink, [1, 2], false)).toBe(true);
	});

	it("auto-chooses with a single destination off PvE island", () => {
		isOnPveIslandMock.mockReturnValue(false);
		expect(canAutoChooseDestination(makePlayer(10, 6), null, [1], false)).toBe(true);
	});

	it("does not auto-choose with a single destination when on the very last map link", () => {
		isOnPveIslandMock.mockReturnValue(false);
		expect(canAutoChooseDestination(makePlayer(LAST_MAP_LINK, 6), null, [1], false)).toBe(false);
	});

	it("does not auto-choose on the PvE island with several destinations", () => {
		isOnPveIslandMock.mockReturnValue(true);
		expect(canAutoChooseDestination(makePlayer(10, 6), fakeLink, [1, 2], false)).toBe(false);
	});

	it("auto-chooses a forced link on the PvE island when there is a single destination", () => {
		isOnPveIslandMock.mockReturnValue(true);
		expect(canAutoChooseDestination(makePlayer(10, 6), fakeLink, [1], false)).toBe(true);
	});

	it("does not auto-choose with several destinations and no forced link", () => {
		isOnPveIslandMock.mockReturnValue(false);
		expect(canAutoChooseDestination(makePlayer(10, 6), null, [1, 2], false)).toBe(false);
	});
});

/**
 * Player standing on map location 1, about to choose the destination of their next trip
 */
const makeTravellingPlayer = (): Player =>
	({
		id: 1,
		keycloakId: "destination-player",
		mapLinkId: 1,
		getDestinationId: (): number => 1,
		getPreviousMapId: (): number => 0,
		effectRemainingTime: (): number => 0,
		getAffection: (): null => null,
		getAffectionEffects(this: Player): AffectionEffects | null {
			return this.getAffection()?.effects ?? null;
		}
	} as Player);

describe("chooseDestination of a player drawing the destination at random", () => {
	it("starts a trip to a destination drawn at random without asking, tells why, then the affection has played", async () => {
		capturedDestinationCollector = undefined;
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(false);
		getCityByMapIdMock.mockReturnValue(undefined);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLinkByLocationsMock.mockImplementation((_startMap: number, endMap: number) => ({
			id: endMap, endMap, tripDuration: 10
		}));
		getMapLocationByIdMock.mockReturnValue(cavernLocation);
		vi.spyOn(RandomUtils.crowniclesRandom, "pick").mockReturnValue(3);
		const player = {
			...makeTravellingPlayer(),
			getAffection: (): Effect => Effect.LOST
		} as Player;
		const response: CrowniclesPacket[] = [];

		await chooseDestination({} as never, player, null, response);

		expect(capturedDestinationCollector).toBeUndefined();
		expect(RandomUtils.crowniclesRandom.pick).toHaveBeenCalledWith([2, 3]);
		expect(startTravelMock).toHaveBeenCalledWith(player, expect.objectContaining({ endMap: 3 }), expect.any(Number));
		expect(response).toEqual([
			expect.objectContaining({
				mapId: 3,
				randomDestinationAffectionId: Effect.LOST.id
			})
		]);
		expect(onDestinationChosenUnderLock).toHaveBeenCalledWith(player, {
			response,
			notify: true
		});
	});

	it("follows a link forced by an outcome rather than the affection", async () => {
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(false);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLocationByIdMock.mockReturnValue(cavernLocation);
		const forcedLink = {
			id: 2, endMap: 2, tripDuration: 10
		} as MapLink;
		const player = {
			...makeTravellingPlayer(),
			getAffection: (): Effect => Effect.LOST
		} as Player;
		const response: CrowniclesPacket[] = [];

		await chooseDestination({} as never, player, forcedLink, response);

		expect(response).toEqual([expect.objectContaining({ mapId: 2 })]);
		expect(response[0]).toMatchObject({ randomDestinationAffectionId: undefined });
		expect(onDestinationChosenUnderLock).not.toHaveBeenCalled();
	});
});

describe("chooseDestination collector", () => {
	it("shows all royal departure durations, but keeps ordinary journey durations uncertain", async () => {
		vi.clearAllMocks();
		getCityByMapIdMock.mockReturnValue(undefined);
		isOnPveIslandMock.mockReturnValue(false);
		getNextPlayerAvailableMapsMock.mockReturnValue([6, 10]);
		getMapLinkByLocationsMock.mockImplementation((_start: number, end: number) => ({id: end + 80, endMap: end, tripDuration: 60}));
		getMapLocationByIdMock.mockImplementation((mapId: number) => ({
			type: mapId === 29 ? MapLocationConstants.TYPES.CASTLE_THRONE : MapLocationConstants.TYPES.VILLAGE
		}));
		const randomDuration = vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);
		try {
			const audiencePlayer = {
				...makePlayer(75, 29), keycloakId: "newcomer", effectRemainingTime: (): number => 0, getAffection: (): null => null, getAffectionEffects: (): null => null
			} as unknown as Player;
			await chooseDestination({} as never, audiencePlayer, null, [], {allowStayInCity: false});
			const firstChoices = capturedDestinationCollector!.creationPacket("first", 0).reactions;
			expect(firstChoices).toEqual(expect.arrayContaining([
				expect.objectContaining({data: expect.objectContaining({mapId: 6, tripDuration: 60})}),
				expect.objectContaining({data: expect.objectContaining({mapId: 10, tripDuration: 60})})
			]));

			const otherPlayer = {
				...makePlayer(81, 23), keycloakId: "veteran", effectRemainingTime: (): number => 0, getAffection: (): null => null, getAffectionEffects: (): null => null
			} as unknown as Player;
			await chooseDestination({} as never, otherPlayer, null, [], {allowStayInCity: false});
			const laterChoices = capturedDestinationCollector!.creationPacket("later", 0).reactions;
			expect(laterChoices.map(choice => Reflect.get(choice.data, "tripDuration"))).toEqual([undefined, undefined]);
		}
		finally {
			randomDuration.mockRestore();
		}
	});

	it("tells for each destination its biomes, and whether the pet may leave in expedition there", async () => {
		capturedDestinationCollector = undefined;
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(true);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLinkByLocationsMock.mockImplementation((_startMap: number, endMap: number) => ({
			id: endMap, endMap, tripDuration: 10
		}));
		const biomes: Record<number, Biome[]> = {
			2: [ExpeditionConstants.EXPEDITION_LOCATION_TYPES.PLAINS],
			3: [ExpeditionConstants.EXPEDITION_LOCATION_TYPES.COAST, ExpeditionConstants.EXPEDITION_LOCATION_TYPES.SWAMP]
		};
		getMapLocationByIdMock.mockImplementation((mapId: number) => ({
			type: "la",
			biomes: biomes[mapId]
		}));

		const player = makeTravellingPlayer();

		await chooseDestination({} as never, player, null, [], { allowStayInCity: false });

		expect(capturedDestinationCollector?.creationPacket("id", 0).reactions.map(reaction => reaction.data)).toEqual([
			expect.objectContaining({
				mapId: 2,
				biomes: biomes[2],
				allowsExpeditions: true
			}),
			expect.objectContaining({
				mapId: 3,
				biomes: biomes[3],
				allowsExpeditions: false
			})
		]);
	});

	it("retries travel persistence after a connection setup timeout", async () => {
		capturedEndCallback = undefined;
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(true);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLinkByLocationsMock.mockReturnValue({
			id: 12, endMap: 2, tripDuration: 10
		});
		getMapLocationByIdMock.mockReturnValue(cavernLocation);

		const connectionTimeout = Object.assign(new Error("Connection timeout: failed to create socket"), {
			name: "SequelizeConnectionError",
			parent: {
				code: "ER_CONNECTION_TIMEOUT",
				sql: null
			}
		});
		startTravelMock
			.mockRejectedValueOnce(connectionTimeout)
			.mockResolvedValueOnce(undefined);

		const player = makeTravellingPlayer();

		await chooseDestination({} as never, player, null, [], { allowStayInCity: false });

		if (!capturedEndCallback) {
			throw new Error("Expected destination collector callback to be set");
		}

		await expect(capturedEndCallback({
			getFirstReaction: () => ({
				reaction: {
					type: "chooseDestination",
					data: { mapId: 2 }
				}
			})
		}, [])).resolves.toBeUndefined();

		expect(startTravelMock).toHaveBeenCalledTimes(2);
		expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith(
			player.keycloakId,
			BlockingConstants.REASONS.CHOOSE_DESTINATION
		);
	});

	it("draws the road of a player who did not answer, and says so", async () => {
		capturedEndCallback = undefined;
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(true);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLinkByLocationsMock.mockReturnValue({
			id: 12, endMap: 2, tripDuration: 10
		});
		getMapLocationByIdMock.mockReturnValue(cavernLocation);
		startTravelMock.mockResolvedValue(undefined);
		await chooseDestination({} as never, makeTravellingPlayer(), null, [], { allowStayInCity: false });

		const unanswered: unknown[] = [];
		await capturedEndCallback?.({ getFirstReaction: () => null }, unanswered);
		expect(unanswered).toEqual([expect.objectContaining({ mapId: 2, isUnanswered: true })]);

		const answered: unknown[] = [];
		await capturedEndCallback?.({
			getFirstReaction: () => ({
				reaction: {
					type: "chooseDestination", data: { mapId: 2 }
				}
			})
		}, answered);
		expect(answered).toEqual([expect.not.objectContaining({ isUnanswered: expect.anything() })]);
	});

	it("does not retry travel persistence when a query may have been sent", async () => {
		capturedEndCallback = undefined;
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(true);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLinkByLocationsMock.mockReturnValue({
			id: 12, endMap: 2, tripDuration: 10
		});
		getMapLocationByIdMock.mockReturnValue(cavernLocation);

		const ambiguousConnectionTimeout = Object.assign(new Error("Connection timeout after a query was sent"), {
			name: "SequelizeConnectionError",
			parent: {
				code: "ER_CONNECTION_TIMEOUT",
				sql: "UPDATE players SET mapLinkId = ?"
			}
		});
		startTravelMock.mockRejectedValue(ambiguousConnectionTimeout);

		const player = makeTravellingPlayer();

		await chooseDestination({} as never, player, null, [], { allowStayInCity: false });

		if (!capturedEndCallback) {
			throw new Error("Expected destination collector callback to be set");
		}

		await expect(capturedEndCallback({
			getFirstReaction: () => ({
				reaction: {
					type: "chooseDestination",
					data: { mapId: 2 }
				}
			})
		}, [])).rejects.toBe(ambiguousConnectionTimeout);

		expect(startTravelMock).toHaveBeenCalledTimes(1);
		expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith(
			player.keycloakId,
			BlockingConstants.REASONS.CHOOSE_DESTINATION
		);
	});

	it("releases the destination lock when travel persistence fails", async () => {
		capturedEndCallback = undefined;
		vi.clearAllMocks();
		isOnPveIslandMock.mockReturnValue(true);
		getNextPlayerAvailableMapsMock.mockReturnValue([2, 3]);
		getMapLinkByLocationsMock.mockReturnValue({
			id: 12, endMap: 2, tripDuration: 10
		});
		getMapLocationByIdMock.mockReturnValue(cavernLocation);
		startTravelMock.mockRejectedValue(new Error("Database connection timed out"));

		const player = makeTravellingPlayer();

		await chooseDestination({} as never, player, null, [], { allowStayInCity: false });

		if (!capturedEndCallback) {
			throw new Error("Expected destination collector callback to be set");
		}

		await expect(capturedEndCallback({
			getFirstReaction: () => ({
				reaction: {
					type: "chooseDestination",
					data: { mapId: 2 }
				}
			})
		}, [])).rejects.toThrow("Database connection timed out");

		expect(BlockingUtils.unblockPlayer).toHaveBeenCalledWith(
			player.keycloakId,
			BlockingConstants.REASONS.CHOOSE_DESTINATION
		);
	});
});
