import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs as shopFuncs } from "../../../src/core/smallEvents/shop";
import { smallEventFuncs as epicItemShopFuncs } from "../../../src/core/smallEvents/epicItemShop";
import {
	generateRandomItem, getItemValue, giveItemToPlayer
} from "../../../src/core/utils/ItemUtils";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorAnyShopSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorAnyShopSmallEvent";
import {
	createTestPlayer, reactWith, runSmallEvent, SmallEventRun, TestPlayer, useSmallEventHarness
} from "./SmallEventHarness";

vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", async () => ({
	withLockedPlayerAndMissionsSafe: (await import("./SmallEventHarness")).lockedPlayerPassthrough
}));

vi.mock("../../../src/core/utils/ItemUtils", async importOriginal => {
	const actual = await importOriginal<typeof import("../../../src/core/utils/ItemUtils")>();
	return {
		...actual,
		generateRandomItem: vi.fn(actual.generateRandomItem),
		toItemWithDetails: vi.fn().mockReturnValue({}),
		giveItemToPlayer: vi.fn().mockResolvedValue(undefined)
	};
});

const MERCHANTS = [
	["travelling merchant", shopFuncs, SmallEventConstants.SHOP.BASE_MULTIPLIER],
	["antiquarian", epicItemShopFuncs, SmallEventConstants.EPIC_ITEM_SHOP.BASE_MULTIPLIER]
] as const;

function offerOf(run: SmallEventRun): ReactionCollectorAnyShopSmallEventData {
	return run.collector?.creationPacket.data.data as ReactionCollectorAnyShopSmallEventData;
}

function createBuyer(karma: number): TestPlayer {
	return Object.assign(createTestPlayer({
		karma, money: 10_000_000
	}), {
		getDestination: (): { id: number } => ({ id: MapConstants.LOCATIONS_IDS.MOUNT_CELESTRUM }),
		getPreviousMap: (): { id: number } => ({ id: MapConstants.LOCATIONS_IDS.MOUNT_CELESTRUM })
	});
}

describe.each(MERCHANTS)("prices of the %s", (_name, funcs, baseMultiplier) => {
	useSmallEventHarness();

	beforeEach(() => {
		vi.mocked(generateRandomItem).mockClear();
		vi.mocked(giveItemToPlayer).mockClear();
		vi.spyOn(MissionsController, "update").mockResolvedValue(undefined as never);

		// Neither a scam nor a great deal
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);
	});

	it.each([
		[100, 0.8, "discount"],
		[50, 0.9, "discount"],
		[49, 1, undefined],
		[-29, 1, undefined],
		[-30, 1.15, "markup"],
		[-50, 1.3, "markup"]
	])("follow a karma of %i, and the player pays the price they were shown", async (karma, karmaMultiplier, karmaReaction) => {
		const player = createBuyer(karma);

		const run = await runSmallEvent(funcs, player);

		const offer = offerOf(run);
		const value = getItemValue(vi.mocked(generateRandomItem).mock.results[0].value);
		expect(offer.price).toBe(Math.round(value * baseMultiplier * karmaMultiplier));
		expect(offer.karmaReaction).toBe(karmaReaction);

		await reactWith(run, ReactionCollectorAcceptReaction);

		expect(player.money).toBe(10_000_000 - offer.price);
		expect(player.karma).toBe(karma);
	});
});
