import {
	afterEach, describe, expect, it, vi
} from "vitest";
import {
	getApothecaryShopItems, getRemainingApothecaryRemedies
} from "../../../src/core/utils/ApothecaryShopItems";
import {
	Player, Players
} from "../../../src/core/database/game/models/Player";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import * as ItemUtils from "../../../src/core/utils/ItemUtils";
import { CommandShopBoughtTooMuchRemedies } from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ShopItemType } from "../../../../Lib/src/constants/LogsConstants";
import { asPlayer } from "../ModelStubs";

const HERBAL_TEA_POTION_ID = 98;

const veteran = asPlayer({
	id: 7, keycloakId: "kc", level: 110
});

const newcomer = asPlayer({
	id: 8, keycloakId: "newcomer", level: 30
});

function boughtThisWeek(amount: number): void {
	vi.spyOn(LogsReadRequests, "getAmountOfShopItemsBoughtByPlayerThisWeek").mockResolvedValue(amount);
}

async function buyHerbalTea(buyer: Player): Promise<{
	bought: boolean | unknown; response: CrowniclesPacket[];
}> {
	vi.spyOn(Players, "getById").mockResolvedValue(buyer);
	const herbalTea = getApothecaryShopItems(buyer).find(item => item.id === ShopItemType.REMEDY_HERBAL_TEA);
	if (!herbalTea) {
		throw new Error("The apothecary does not sell the herbal tea");
	}
	const response: CrowniclesPacket[] = [];
	const bought = await herbalTea.buyCallback(response, buyer.id, {} as PacketContext, 1);
	return {
		bought, response
	};
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("getApothecaryShopItems", () => {
	it("sells every cooked remedy one at a time, dearer for a harder recipe", () => {
		const prices = new Map(getApothecaryShopItems(veteran).map(item => [item.id, item.price]));

		expect([...prices.keys()]).toEqual([
			ShopItemType.REMEDY_HERBAL_TEA,
			ShopItemType.REMEDY_MOON_INFUSION,
			ShopItemType.REMEDY_FIERY_BROTH,
			ShopItemType.REMEDY_STEW,
			ShopItemType.REMEDY_POULTICE,
			ShopItemType.REMEDY_CRYSTAL_OINTMENT
		]);
		expect(prices.get(ShopItemType.REMEDY_HERBAL_TEA)).toBe(7200);
		expect(prices.get(ShopItemType.REMEDY_CRYSTAL_OINTMENT)).toBe(14350);
		expect(getApothecaryShopItems(veteran).every(item => item.amounts.length === 1 && item.amounts[0] === 1)).toBe(true);
	});
});

describe("getRemainingApothecaryRemedies", () => {
	it("counts down the remedies bought this week from the limit of the rank, never below zero", async () => {
		boughtThisWeek(0);
		const none = await getRemainingApothecaryRemedies("kc", 30);
		boughtThisWeek(1);
		const one = await getRemainingApothecaryRemedies("kc", 30);
		const oneAsVeteran = await getRemainingApothecaryRemedies("kc", 90);
		boughtThisWeek(5);
		const many = await getRemainingApothecaryRemedies("kc", 30);

		expect([none, one, oneAsVeteran, many]).toEqual([2, 1, 3, 0]);
		expect(LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek).toHaveBeenCalledWith("kc", expect.arrayContaining([ShopItemType.REMEDY_HERBAL_TEA, ShopItemType.REMEDY_CRYSTAL_OINTMENT]));
	});

	it("never runs out for the renowned adventurers", async () => {
		boughtThisWeek(50);

		expect(await getRemainingApothecaryRemedies("kc", 110)).toBe(Number.POSITIVE_INFINITY);
		expect(LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek).not.toHaveBeenCalled();
	});
});

describe("buying a remedy", () => {
	it("gives the remedy while the player has remedies left this week", async () => {
		boughtThisWeek(1);
		const give = vi.spyOn(ItemUtils, "giveItemToPlayer").mockResolvedValue(undefined);

		const { bought } = await buyHerbalTea(newcomer);

		expect(bought).toBe(true);
		expect(give).toHaveBeenCalledWith(expect.any(Array), expect.anything(), newcomer, expect.objectContaining({ id: HERBAL_TEA_POTION_ID }));
	});

	it("sells to the renowned adventurers whatever they already bought this week", async () => {
		boughtThisWeek(50);
		vi.spyOn(ItemUtils, "giveItemToPlayer").mockResolvedValue(undefined);

		const { bought } = await buyHerbalTea(veteran);

		expect(bought).toBe(true);
	});

	it("refuses the sale and keeps the money once the remedies of the week are bought", async () => {
		boughtThisWeek(2);
		const give = vi.spyOn(ItemUtils, "giveItemToPlayer").mockResolvedValue(undefined);

		const {
			bought, response
		} = await buyHerbalTea(newcomer);

		expect(bought).toBe(false);
		expect(give).not.toHaveBeenCalled();
		expect(response.some(packet => packet instanceof CommandShopBoughtTooMuchRemedies)).toBe(true);
	});
});
