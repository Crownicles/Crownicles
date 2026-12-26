import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { crowniclesInstance } from "../../../src/app";
import { MapLocationConstants } from "../../../../Lib/src/constants/MapLocationConstants";
import type { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import type { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import type { Player } from "../../../src/core/database/game/models/Player";
import {
	MapLink, MapLinkDataController
} from "../../../src/data/MapLink";
import {
	MapLocation, MapLocationDataController
} from "../../../src/data/MapLocation";
import { smallEventFuncs } from "../../../src/core/smallEvents/cart";
import { PlayerSmallEvents } from "../../../src/core/database/game/models/PlayerSmallEvent";
import { withLockedPlayerAndMissionsSafe } from "../../../src/core/utils/withLockedPlayerAndMissionsSafe";
import {
	ReactionCollectorCart, ReactionCollectorCartData
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCart";
import { Effect } from "../../../../Lib/src/types/Effect";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventCartPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventCartPacket";
import { AFFECTION_CASES } from "./SmallEventHarness";

let capturedEndCallback: ((collector: { getFirstReaction: () => unknown }, response: unknown[]) => Promise<void>) | undefined;
let capturedCollector: ReactionCollectorCart | undefined;

vi.mock("../../../src/app", () => ({
	crowniclesInstance: {
		logsDatabase: {
			logTeleportation: vi.fn().mockResolvedValue(undefined)
		}
	}
}));

vi.mock("../../../src/core/database/game/models/PlayerSmallEvent", () => ({
	PlayerSmallEvents: {
		calculateCurrentScore: vi.fn(),
		removeSmallEventsOfPlayer: vi.fn()
	}
}));

vi.mock("../../../src/core/utils/BlockingUtils", () => ({
	BlockingUtils: {
		blockPlayerUntil: vi.fn(),
		unblockPlayer: vi.fn()
	}
}));

vi.mock("../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(collector: ReactionCollectorCart, _context: unknown, _options: unknown, endCallback: typeof capturedEndCallback) {
			capturedCollector = collector;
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

vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", () => ({
	withLockedPlayerAndMissionsSafe: vi.fn()
}));

vi.mock("../../../src/data/MapLink", () => ({
	MapLinkDataController: {
		instance: {
			generateRandomMapLinkDifferentOfCurrent: vi.fn(),
			getById: vi.fn()
		}
	}
}));

vi.mock("../../../src/data/MapLocation", () => ({
	MapLocationDataController: {
		instance: {
			getById: vi.fn()
		}
	}
}));

vi.mock("../../../../Lib/src/utils/RandomUtils", () => ({
	RandomUtils: {
		crowniclesRandom: {
			realZeroToOneInclusive: vi.fn().mockReturnValue(0)
		}
	}
}));

const ORIGIN_MAP_LINK = {
	id: 1,
	startMap: 1,
	endMap: 2
};

describe("cart small event", () => {
	const player = {
		id: 1,
		keycloakId: "cart-player",
		money: 2000,
		mapLinkId: 1,
		isMoneyFrozen: (): boolean => false,
		addScore: vi.fn().mockResolvedValue(undefined),
		spendMoney: vi.fn(),
		save: vi.fn().mockResolvedValue(undefined),
		getAffection: (): Effect | null => null,

		// The effects of the affection the test gives, without any inherited from a fusion
		getAffectionEffects(): Effect["effects"] | null {
			return this.getAffection()?.effects ?? null;
		}
	};

	// The cart only reads a few members of the player: the stub cannot be typed as the whole Sequelize model
	const playerStub = player as unknown as Player;

	beforeEach(() => {
		capturedEndCallback = undefined;
		capturedCollector = undefined;
		player.getAffection = (): Effect | null => null;
		vi.clearAllMocks();
		player.money = 2000;
		player.mapLinkId = 1;
		player.spendMoney.mockImplementation(async () => {
			player.mapLinkId = 1;
		});
		vi.mocked(MapLinkDataController.instance.generateRandomMapLinkDifferentOfCurrent).mockReturnValue({
			id: 2,
			endMap: 3
		} as MapLink);
		vi.mocked(MapLinkDataController.instance.getById).mockReturnValue(ORIGIN_MAP_LINK as MapLink);
		vi.mocked(MapLocationDataController.instance.getById).mockReturnValue({ type: MapLocationConstants.TYPES.PLAINS } as MapLocation);
		vi.mocked(PlayerSmallEvents.calculateCurrentScore).mockResolvedValue(0);
		vi.mocked(PlayerSmallEvents.removeSmallEventsOfPlayer).mockResolvedValue(undefined);
		vi.mocked(withLockedPlayerAndMissionsSafe).mockImplementation(async (_player, _caller, callback) => {
			await callback(playerStub);
		});
	});

	it("applies the destination after spendMoney reloads the player", async () => {
		smallEventFuncs.executeSmallEvent(playerStub, {
			response: [], context: {} as PacketContext, playerActiveObjects: {} as PlayerActiveObjects
		});

		if (!capturedEndCallback) {
			throw new Error("Expected cart collector callback to be set");
		}
		await capturedEndCallback({
			getFirstReaction: () => ({
				reaction: { type: ReactionCollectorAcceptReaction.name }
			})
		}, []);

		expect(player.mapLinkId).toBe(2);
		expect(MapLinkDataController.instance.getById).toHaveBeenCalledWith(1);
		expect(crowniclesInstance?.logsDatabase.logTeleportation).toHaveBeenCalledWith(
			player.keycloakId,
			ORIGIN_MAP_LINK,
			expect.objectContaining({ id: 2 })
		);
		expect(player.spendMoney.mock.invocationCallOrder[0])
			.toBeLessThan(player.save.mock.invocationCallOrder[0]);
	});

	it.each([
		{
			case: "tells what the ride cost and where it ended", affection: null, arrival: { arrivalMapId: 3 }
		},
		{
			case: "keeps the arrival from a player their affection has lost", affection: Effect.LOST, arrival: {}
		}
	])("$case", async ({
		affection, arrival
	}) => {
		player.getAffection = (): Effect | null => affection;
		smallEventFuncs.executeSmallEvent(playerStub, {
			response: [], context: {} as PacketContext, playerActiveObjects: {} as PlayerActiveObjects
		});
		const response: CrowniclesPacket[] = [];
		await capturedEndCallback?.({
			getFirstReaction: () => ({
				reaction: { type: ReactionCollectorAcceptReaction.name }
			})
		}, response);
		const [{
			price, arrivalMapId
		}] = response as SmallEventCartPacket[];
		expect(price).toBe(SmallEventConstants.CART.TRANSPARENT_TP_PRICE);
		expect({ ...arrivalMapId === undefined ? {} : { arrivalMapId } }).toEqual(arrival);
	});

	describe("a player who cannot know where the cart goes", () => {
		const SCAM_CHANCE = SmallEventConstants.CART.SCAM_THRESHOLD;

		function offeredCart(affection: Effect | null): ReactionCollectorCartData {
			player.getAffection = (): Effect | null => affection;
			smallEventFuncs.executeSmallEvent(player as Player, {
				response: [], context: {} as never, playerActiveObjects: {} as never
			});
			if (!capturedCollector) {
				throw new Error("Expected the cart collector to be built");
			}
			return capturedCollector.creationPacket("cart", 0).data.data;
		}

		it.each(AFFECTION_CASES)("does not learn the destination during an affection that hides it (%s)", (_id, affection) => {
			const cart = offeredCart(affection);

			const hidden = affection?.effects.disoriented === true || affection?.effects.masksChoices === true;
			expect(cart.displayedDestination).toEqual(hidden
				? {
					isDisplayed: false, hiddenByAffection: true
				}
				: {
					isDisplayed: true, id: 3, type: MapLocationConstants.TYPES.PLAINS
				});
			expect(cart.price).toBe(SmallEventConstants.CART.TRANSPARENT_TP_PRICE);
		});

		it("pays the price of the cart it met and goes where the cart goes, never tricked by a scam", async () => {
			vi.mocked(RandomUtils.crowniclesRandom.realZeroToOneInclusive).mockReturnValueOnce(SCAM_CHANCE);
			vi.mocked(MapLinkDataController.instance.generateRandomMapLinkDifferentOfCurrent)
				.mockReturnValueOnce({
					id: 2, endMap: 3
				} as never)
				.mockReturnValueOnce({
					id: 5, endMap: 6
				} as never);
			player.spendMoney.mockImplementation(() => Promise.resolve());

			const cart = offeredCart(Effect.LOST);
			const response: CrowniclesPacket[] = [];
			await capturedEndCallback?.({
				getFirstReaction: () => ({
					reaction: { type: ReactionCollectorAcceptReaction.name }
				})
			}, response);

			expect(cart.price).toBe(SmallEventConstants.CART.SCAM_TP_PRICE);
			expect(player.spendMoney).toHaveBeenCalledWith(expect.objectContaining({ amount: SmallEventConstants.CART.SCAM_TP_PRICE }));
			expect(player.mapLinkId).toBe(2);
			expect(response).toContainEqual(expect.objectContaining({
				isScam: false, isDisplayed: false
			}));
		});
	});
});
