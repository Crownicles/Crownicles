import {
	describe, expect, it
} from "vitest";
import {
	capHealthLoss,
	getDebtCap,
	getHealthAlert,
	getHealthLossCap,
	getRememberedRepairBill,
	getRepairBill,
	getRepairPrice,
	getFullRecoveryTime,
	getRespawnHealth,
	getRespawnHealthRatio,
	getRespawnScoreLoss,
	rememberRepairBill,
	settleRepairBill
} from "../../src/utils/RespawnUtils";
import {
	HEALTH_ALERTS, RespawnConstants
} from "../../src/constants/RespawnConstants";
import { ItemRarity } from "../../src/constants/ItemConstants";
import { asMilliseconds } from "../../src/utils/TimeUtils";
import { ItemEnchantment } from "../../src/types/ItemEnchantment";
import { AlterationConstants } from "../../src/constants/AlterationConstants";

describe("RespawnUtils", () => {
	describe("capHealthLoss", () => {
		it("caps a loss at the share of the max health", () => {
			expect(capHealthLoss(-120, {
				maxHealth: 100, capRatio: 0.6
			})).toBe(-60);
			expect(capHealthLoss(-120, {
				maxHealth: 100, capRatio: 0.9
			})).toBe(-90);
		});

		it("rounds the cap down, so that a loss never takes more than the share", () => {
			expect(getHealthLossCap({
				maxHealth: 15, capRatio: 0.6
			})).toBe(9);
			expect(capHealthLoss(-50, {
				maxHealth: 15, capRatio: 0.6
			})).toBe(-9);
		});

		it("keeps the losses under the cap and the gains", () => {
			expect(capHealthLoss(-60, {
				maxHealth: 100, capRatio: 0.6
			})).toBe(-60);
			expect(capHealthLoss(-20, {
				maxHealth: 100, capRatio: 0.6
			})).toBe(-20);
			expect(capHealthLoss(500, {
				maxHealth: 100, capRatio: 0.6
			})).toBe(500);
			expect(capHealthLoss(0, {
				maxHealth: 100, capRatio: 0.6
			})).toBe(0);
		});
	});

	describe("getHealthAlert", () => {
		it("alerts under the low health share of the max health", () => {
			expect(getHealthAlert({
				health: 29, maxHealth: 100, capRatio: 0.6
			})).toBe(HEALTH_ALERTS.LOW_HEALTH);
			expect(getHealthAlert({
				health: 0, maxHealth: 100, capRatio: 0.6
			})).toBe(HEALTH_ALERTS.LOW_HEALTH);
		});

		it("hints that a single loss can kill when the health is within its cap", () => {
			expect(getHealthAlert({
				health: 30, maxHealth: 100, capRatio: 0.6
			})).toBe(HEALTH_ALERTS.ONE_HIT);
			expect(getHealthAlert({
				health: 60, maxHealth: 100, capRatio: 0.6
			})).toBe(HEALTH_ALERTS.ONE_HIT);
			expect(getHealthAlert({
				health: 89, maxHealth: 100, capRatio: 0.9
			})).toBe(HEALTH_ALERTS.ONE_HIT);
		});

		it("stays silent above the cap of a single loss", () => {
			expect(getHealthAlert({
				health: 61, maxHealth: 100, capRatio: 0.6
			})).toBeNull();
			expect(getHealthAlert({
				health: 100, maxHealth: 100, capRatio: 0.6
			})).toBeNull();
		});
	});

	describe("getRespawnHealth", () => {
		const HOUR = 3_600_000;

		it("gives back the respawn share of the max health right after the death, rounded up", () => {
			expect(getRespawnHealth(100, asMilliseconds(0))).toBe(30);
			expect(getRespawnHealth(15, asMilliseconds(0))).toBe(5);
			expect(getRespawnHealth(10, asMilliseconds(0))).toBe(3);
		});

		it("gives back more at the pace of the sleep while the player stays down, up to the whole health", () => {
			expect(getRespawnHealth(100, asMilliseconds(4 * HOUR))).toBe(50);
			expect(getRespawnHealth(60, asMilliseconds(8 * HOUR))).toBe(42);
			expect(getRespawnHealth(100, asMilliseconds(14 * HOUR))).toBe(100);
			expect(getRespawnHealth(100, asMilliseconds(40 * HOUR))).toBe(100);
		});

		it("never gives back less than right after the death, whatever a clock gone back says", () => {
			expect(getRespawnHealth(100, asMilliseconds(-HOUR))).toBe(30);
		});
	});

	describe("getFullRecoveryTime", () => {
		it("lasts until the pace of the sleep made up the whole health, and no more", () => {
			expect(getFullRecoveryTime()).toBe(14 * 3_600_000);
			expect(getRespawnHealthRatio(getFullRecoveryTime())).toBe(1);
			expect(getRespawnHealthRatio(asMilliseconds(getFullRecoveryTime() - 60_000))).toBeLessThan(1);
		});
	});

	describe("getRespawnScoreLoss", () => {
		it("takes the fixed loss of the level", () => {
			expect(getRespawnScoreLoss({
				score: 1_000_000, level: 1
			})).toBe(975);
			expect(getRespawnScoreLoss({
				score: 1_000_000, level: 100
			})).toBe(8400);
		});

		it("never takes more than the share of the score", () => {
			expect(getRespawnScoreLoss({
				score: 5000, level: 100
			})).toBe(500);
			expect(getRespawnScoreLoss({
				score: 9000, level: 1
			})).toBe(900);
			expect(getRespawnScoreLoss({
				score: 9741, level: 1
			})).toBe(974);
			expect(getRespawnScoreLoss({
				score: 0, level: 50
			})).toBe(0);
		});
	});

	describe("getDebtCap", () => {
		it("grows with the square of the level", () => {
			expect(getDebtCap({ level: 1 })).toBe(12004);
			expect(getDebtCap({ level: 25 })).toBe(14500);
			expect(getDebtCap({ level: 50 })).toBe(22000);
			expect(getDebtCap({ level: 100 })).toBe(52000);
			expect(getDebtCap({ level: 125 })).toBe(74500);
		});

		it("never exceeds the maximum debt", () => {
			expect(getDebtCap({ level: 149 })).toBe(RespawnConstants.DEBT_CAP.MAX);
			expect(getDebtCap({ level: 300 })).toBe(RespawnConstants.DEBT_CAP.MAX);
		});
	});

	describe("getRepairPrice", () => {
		it("charges the value of an item without upgrade nor enchantment", () => {
			expect(getRepairPrice({
				value: 20, rarity: ItemRarity.COMMON, level: 0, enchantmentId: null
			})).toBe(20);
			expect(getRepairPrice({
				value: 1690, rarity: ItemRarity.EPIC, level: 0, enchantmentId: null
			})).toBe(1690);
		});

		it("adds the price of every upgrade level reached, times the multiplier", () => {
			expect(getRepairPrice({
				value: 1690, rarity: ItemRarity.EPIC, level: 2, enchantmentId: null
			})).toBe(3065);
		});

		it("adds the enchanter money price of the enchantment, times the multiplier", () => {
			expect(getRepairPrice({
				value: 1690, rarity: ItemRarity.EPIC, level: 2, enchantmentId: ItemEnchantment.DEFENSE_2.id
			})).toBe(20565);
			expect(getRepairPrice({
				value: 5000, rarity: ItemRarity.LEGENDARY, level: 4, enchantmentId: ItemEnchantment.ALL_ATTACK_3.id
			})).toBe(37625);
		});

		it("counts the level of the royal blacksmith, modulated by the rarity", () => {
			expect(getRepairPrice({
				value: 10000, rarity: ItemRarity.MYTHICAL, level: 5, enchantmentId: ItemEnchantment.MAX_ENERGY_3.id
			})).toBe(73498);
		});

		it("ignores an unknown enchantment", () => {
			expect(getRepairPrice({
				value: 1690, rarity: ItemRarity.EPIC, level: 0, enchantmentId: "unknown"
			})).toBe(1690);
		});
	});

	describe("getRepairBill", () => {
		it("adds the repair of every equipped item", () => {
			expect(getRepairBill([
				{
					value: 20, rarity: ItemRarity.COMMON, level: 0, enchantmentId: null
				},
				{
					value: 1690, rarity: ItemRarity.EPIC, level: 2, enchantmentId: null
				}
			])).toBe(3085);
		});

		it("is free without equipment", () => {
			expect(getRepairBill([])).toBe(0);
		});
	});

	describe("rememberRepairBill", () => {
		it("adds the bill of the big event after the previous ones", () => {
			expect(rememberRepairBill([], 1000)).toEqual([1000]);
			expect(rememberRepairBill([1000, 900], 10)).toEqual([1000, 900, 10]);
		});

		it("forgets the oldest bill once the big events of the memory are reached", () => {
			let recentBills: number[] = [];
			for (let bigEvent = 1; bigEvent <= RespawnConstants.REPAIR_BILL_MEMORY_BIG_EVENTS; bigEvent++) {
				recentBills = rememberRepairBill(recentBills, bigEvent);
			}

			expect(rememberRepairBill(recentBills, 100)).toEqual([2, 3, 4, 5, 100]);
		});
	});

	describe("getRememberedRepairBill", () => {
		it("bills nothing without a remembered big event", () => {
			expect(getRememberedRepairBill([])).toBe(0);
		});

		it("falls to the next highest bill of the window when the highest one is forgotten", () => {
			let recentBills: number[] = [];
			for (const bill of [1000, 900, 800, 700, 600]) {
				recentBills = rememberRepairBill(recentBills, bill);
			}
			expect(getRememberedRepairBill(recentBills)).toBe(1000);

			expect(getRememberedRepairBill(rememberRepairBill(recentBills, 100))).toBe(900);
		});
	});

	describe("settleRepairBill", () => {
		it("pays the whole bill with the money carried", () => {
			expect(settleRepairBill(3000, {
				money: 5000, debt: 0, debtCap: 12000
			})).toEqual({
				paid: 3000, debtAdded: 0, debtErased: 0, debt: 0
			});
		});

		it("turns the missing money into a debt", () => {
			expect(settleRepairBill(3000, {
				money: 1000, debt: 0, debtCap: 12000
			})).toEqual({
				paid: 1000, debtAdded: 2000, debtErased: 0, debt: 2000
			});
		});

		it("adds the missing money to the debt already owed", () => {
			expect(settleRepairBill(3000, {
				money: 0, debt: 4000, debtCap: 12000
			})).toEqual({
				paid: 0, debtAdded: 3000, debtErased: 0, debt: 7000
			});
		});

		it("erases the part of the debt above the cap", () => {
			expect(settleRepairBill(30000, {
				money: 5000, debt: 0, debtCap: 12000
			})).toEqual({
				paid: 5000, debtAdded: 12000, debtErased: 13000, debt: 12000
			});
			expect(settleRepairBill(3000, {
				money: 0, debt: 11000, debtCap: 12000
			})).toEqual({
				paid: 0, debtAdded: 1000, debtErased: 2000, debt: 12000
			});
		});

		it("never erases a debt already owed above the cap", () => {
			expect(settleRepairBill(3000, {
				money: 0, debt: 15000, debtCap: 12000
			})).toEqual({
				paid: 0, debtAdded: 0, debtErased: 3000, debt: 15000
			});
		});
	});

	it("caps a loss before a fragile affection multiplies it, so that it never takes more than the fragile cap", () => {
		expect(RespawnConstants.HEALTH_LOSS_CAP_RATIO * AlterationConstants.FRAGILE_HEALTH_LOSS_MULTIPLIER)
			.toBeCloseTo(RespawnConstants.FRAGILE_HEALTH_LOSS_CAP_RATIO);
	});
});
