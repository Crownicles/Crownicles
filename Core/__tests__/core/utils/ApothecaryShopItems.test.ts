import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	getApothecaryShopItems, getRemainingApothecaryRemedies
} from "../../../src/core/utils/ApothecaryShopItems";
import { Player } from "../../../src/core/database/game/models/Player";
import { PlayerApothecaryQuota } from "../../../src/core/database/game/models/PlayerApothecaryQuota";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import * as ItemUtils from "../../../src/core/utils/ItemUtils";
import {
	CommandShopBoughtTooMuchRemedies, CommandShopNotEnoughCurrency
} from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	CommandReportCityInventoryFullRes, CommandReportCityOfferChangedRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ErrorMoneyFrozenByDebtPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ShopItemType } from "../../../../Lib/src/constants/LogsConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { asPlayer } from "../ModelStubs";

vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({ withLockedPlayerAndMissions: vi.fn() }));
vi.mock("../../../src/core/database/game/models/InventoryInfo", () => ({
	InventoryInfo: { lockKey: vi.fn() },
	InventoryInfos: { getOfPlayer: vi.fn() }
}));
vi.mock("../../../src/app", () => ({ crowniclesInstance: { logsDatabase: { logMoneyChange: vi.fn() } } }));

const CITY = "boug_coton";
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

function herbalTeaOffer(buyer: Player) {
	const herbalTea = getApothecaryShopItems(buyer, CITY).find(item => item.id === ShopItemType.REMEDY_HERBAL_TEA);
	if (!herbalTea) {
		throw new Error("The apothecary does not sell the herbal tea");
	}
	return herbalTea;
}

beforeEach(() => {
	vi.spyOn(PlayerApothecaryQuota, "findByPk").mockResolvedValue(null);
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("getApothecaryShopItems", () => {
	it("sells every cooked remedy one at a time, dearer for a harder recipe", () => {
		const prices = new Map(getApothecaryShopItems(veteran, CITY).map(item => [item.id, item.price]));

		expect([...prices.keys()]).toEqual([
			ShopItemType.REMEDY_HERBAL_TEA,
			ShopItemType.REMEDY_MOON_INFUSION,
			ShopItemType.REMEDY_HOT_SOUP,
			ShopItemType.REMEDY_HEALING_BALM
		]);
		expect(prices.get(ShopItemType.REMEDY_HERBAL_TEA)).toBe(900);
		expect(prices.get(ShopItemType.REMEDY_HEALING_BALM)).toBe(1150);
		expect(getApothecaryShopItems(veteran, CITY).every(item => item.amounts.length === 1 && item.amounts[0] === 1)).toBe(true);
	});
});

describe("getRemainingApothecaryRemedies", () => {
	it("counts down the remedies bought this week from the limit of the rank, never below zero", async () => {
		boughtThisWeek(0);
		const none = await getRemainingApothecaryRemedies(newcomer);
		boughtThisWeek(1);
		const one = await getRemainingApothecaryRemedies(newcomer);
		const oneAsVeteran = await getRemainingApothecaryRemedies(asPlayer({ ...newcomer, level: 90 }));
		boughtThisWeek(5);
		const many = await getRemainingApothecaryRemedies(newcomer);

		expect([none, one, oneAsVeteran, many]).toEqual([2, 1, 3, 0]);
		expect(LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek).toHaveBeenCalledWith(newcomer.keycloakId, expect.arrayContaining([
			ShopItemType.REMEDY_HERBAL_TEA, ShopItemType.REMEDY_FIERY_BROTH, ShopItemType.REMEDY_STEW,
			ShopItemType.REMEDY_POULTICE, ShopItemType.REMEDY_CRYSTAL_OINTMENT
		]));
	});

	it("never runs out for the renowned adventurers", async () => {
		boughtThisWeek(50);

		expect(await getRemainingApothecaryRemedies(veteran)).toBe(Number.POSITIVE_INFINITY);
		expect(LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek).not.toHaveBeenCalled();
	});
});

describe("buying a remedy", () => {
	let buyer: Player;
	let response: CrowniclesPacket[];

	beforeEach(() => {
		response = [];
		buyer = Object.assign(Object.create(Player.prototype) as Player, newcomer, {
			insideCity: true, getCurrentCityId: () => CITY, effectId: Effect.NO_EFFECT.id,
			money: herbalTeaOffer(newcomer).price, debt: 0, giveItem: vi.fn().mockResolvedValue(true)
		});
		vi.mocked(withLockedPlayerAndMissions).mockImplementation((_id, body) => body(buyer));
		vi.spyOn(PlayerApothecaryQuota, "upsert").mockImplementation(values => {
			const quota = Object.assign(Object.create(PlayerApothecaryQuota.prototype) as PlayerApothecaryQuota, values);
			vi.mocked(PlayerApothecaryQuota.findByPk).mockResolvedValue(quota);
			return Promise.resolve([quota, true]);
		});
		vi.spyOn(MissionsController, "update").mockImplementation((player, _packets, mission) => {
			mission.applyOnLockedPlayer?.(player);
			return Promise.resolve(player);
		});
		vi.spyOn(ItemUtils, "recordItemDelivery").mockResolvedValue(undefined);
		boughtThisWeek(1);
	});

	function buyTea(offer = newcomer) {
		return herbalTeaOffer(offer).buyCallback(response, buyer.id, {} as PacketContext, 1);
	}

	it("charges the quote, includes past sales once and resets on Monday, independently of the audit log", async () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 11, 20, 23, 59, 59));
		expect(await buyTea()).toEqual({ success: true, currencySpent: true });
		expect(buyer.money).toBe(0);
		expect(buyer.giveItem).toHaveBeenCalledWith(expect.objectContaining({ id: HERBAL_TEA_POTION_ID }));
		expect(await getRemainingApothecaryRemedies(newcomer)).toBe(0);
		vi.advanceTimersByTime(1000);
		expect(await getRemainingApothecaryRemedies(newcomer)).toBe(2);
		expect(LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek).toHaveBeenCalledOnce();
	});

	it("sells to the renowned adventurers whatever they already bought this week", async () => {
		boughtThisWeek(50);
		Object.assign(buyer, veteran, { money: herbalTeaOffer(veteran).price });
		expect(await buyTea(veteran)).toEqual({ success: true, currencySpent: true });
		expect(buyer.money).toBe(0);
		expect(PlayerApothecaryQuota.upsert).not.toHaveBeenCalled();
	});

	it("refuses the sale and keeps the money once the remedies of the week are bought", async () => {
		boughtThisWeek(2);
		expect(await buyTea()).toEqual({ success: false });
		expect(buyer.giveItem).not.toHaveBeenCalled();
		expect(buyer.money).toBe(herbalTeaOffer(newcomer).price);
		expect(response.some(packet => packet instanceof CommandShopBoughtTooMuchRemedies)).toBe(true);
	});

	it.each([
		[{ debt: 1 }, ErrorMoneyFrozenByDebtPacket],
		[{ money: herbalTeaOffer(newcomer).price - 1 }, CommandShopNotEnoughCurrency],
		[{ level: 110 }, CommandReportCityOfferChangedRes],
		[{ insideCity: false }, CommandReportCityOfferChangedRes],
		[{ getCurrentCityId: () => "ville_forte" }, CommandReportCityOfferChangedRes],
		[{ effectId: Effect.DEAD.id }, CommandReportCityOfferChangedRes]
	] as const)("rejects a stale purchase with locked state %o", async (changes, packet) => {
		Object.assign(buyer, changes);
		const money = buyer.money;
		expect(await buyTea()).toEqual({ success: false });
		expect(response[0]).toBeInstanceOf(packet);
		expect(buyer.giveItem).not.toHaveBeenCalled();
		expect(buyer.money).toBe(money);
		expect(PlayerApothecaryQuota.upsert).not.toHaveBeenCalled();
	});

	it("refuses a full inventory without payment, quota claim or replacement collector", async () => {
		vi.mocked(buyer.giveItem).mockResolvedValue(false);
		expect(await buyTea()).toEqual({ success: false });
		expect(response).toEqual([expect.any(CommandReportCityInventoryFullRes)]);
		expect(buyer.money).toBe(herbalTeaOffer(newcomer).price);
		expect(PlayerApothecaryQuota.upsert).not.toHaveBeenCalled();
		expect(ItemUtils.recordItemDelivery).not.toHaveBeenCalled();
	});

	it("aborts the transaction instead of accepting a partial debit", async () => {
		vi.spyOn(buyer, "spendMoney").mockImplementation(payment => {
			payment.amount--;
			return Promise.resolve(buyer);
		});
		await expect(buyTea()).rejects.toThrow("Incomplete remedy payment");
		expect(PlayerApothecaryQuota.upsert).not.toHaveBeenCalled();
		expect(ItemUtils.recordItemDelivery).not.toHaveBeenCalled();
	});
});
