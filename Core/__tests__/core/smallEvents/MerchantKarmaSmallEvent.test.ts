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
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	SmallEventShopAcceptPacket, SmallEventShopCannotBuyPacket, SmallEventShopRefusePacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventShopPacket";
import { ReactionCollectorAnyShopSmallEventData } from "../../../../Lib/src/packets/interaction/ReactionCollectorAnyShopSmallEvent";
import {
	createTestPlayer, endWithoutReaction, ignoresOtherPlayers, isBlocked, packetsOf, reactWith, runSmallEvent, SmallEventRun, TestPlayer, useSmallEventHarness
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

describe("purchase from the travelling merchant", () => {
	useSmallEventHarness();
	let player: TestPlayer;
	let run: SmallEventRun;

	beforeEach(async () => {
		vi.mocked(generateRandomItem).mockClear();
		vi.mocked(giveItemToPlayer).mockClear();
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);
		player = createBuyer(0);
		run = await runSmallEvent(shopFuncs, player);
	});

	it("offers the item to the player only, and blocks them until they answer", async () => {
		expect(run.response).toEqual([run.collector?.creationPacket]);
		expect(isBlocked(player)).toBe(true);
		expect(await ignoresOtherPlayers(run)).toBe(true);
	});

	it("gives the shown item, to be resold for little, to a player who has just enough money", async () => {
		const { price } = offerOf(run);
		player.money = price;

		const response = await reactWith(run, ReactionCollectorAcceptReaction);

		expect(packetsOf(response, SmallEventShopAcceptPacket)).toHaveLength(1);
		expect(giveItemToPlayer).toHaveBeenCalledWith(response, expect.anything(), player, vi.mocked(generateRandomItem).mock.results[0].value, {
			resaleMultiplier: SmallEventConstants.SHOP.RESALE_MULTIPLIER
		});
		expect(player.spendMoney).toHaveBeenCalledWith({
			amount: price, response, reason: NumberChangeReason.SMALL_EVENT
		});
		expect(player.money).toBe(0);
		expect(player.save).toHaveBeenCalled();
		expect(isBlocked(player)).toBe(false);
	});

	it.each([
		["refuses", (): ReturnType<typeof endWithoutReaction> => reactWith(run, ReactionCollectorRefuseReaction)],
		["does not answer", (): ReturnType<typeof endWithoutReaction> => endWithoutReaction(run)]
	])("sells nothing to a player who %s", async (_case, answer) => {
		const response = await answer();

		expect(packetsOf(response, SmallEventShopRefusePacket)).toHaveLength(1);
		expect(response).toHaveLength(1);
		expect(giveItemToPlayer).not.toHaveBeenCalled();
		expect(player.spendMoney).not.toHaveBeenCalled();
		expect(isBlocked(player)).toBe(false);
	});

	it("sells nothing to a player who cannot pay the price anymore", async () => {
		player.money = offerOf(run).price - 1;

		const response = await reactWith(run, ReactionCollectorAcceptReaction);

		expect(packetsOf(response, SmallEventShopCannotBuyPacket)).toHaveLength(1);
		expect(giveItemToPlayer).not.toHaveBeenCalled();
		expect(player.spendMoney).not.toHaveBeenCalled();
	});

	it("sells nothing to a player whose money is frozen by a debt, who can still refuse", async () => {
		player.isMoneyFrozen.mockReturnValue(true);

		const response = await reactWith(run, ReactionCollectorAcceptReaction);

		expect(packetsOf(response, SmallEventShopAcceptPacket)).toHaveLength(0);
		expect(giveItemToPlayer).not.toHaveBeenCalled();

		const refused = await reactWith(await runSmallEvent(shopFuncs, player), ReactionCollectorRefuseReaction);
		expect(packetsOf(refused, SmallEventShopRefusePacket)).toHaveLength(1);
	});
});
