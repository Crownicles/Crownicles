import {
	HEALTH_ALERTS, HealthAlert, RespawnConstants
} from "../constants/RespawnConstants";
import { ItemUpgradeLevel } from "../constants/BlacksmithConstants";
import { getUpgradePrice } from "./BlacksmithUtils";
import { ItemEnchantment } from "../types/ItemEnchantment";
import {
	RepairableItem, RepairBillMemory, RepairBillSettlement
} from "../types/RepairBill";

const UPGRADE_LEVELS: readonly ItemUpgradeLevel[] = [
	1,
	2,
	3,
	4,
	5
];

/**
 * Highest health a single loss can take
 * @param maxHealth
 * @param capRatio Share of the max health a single loss can take
 */
export function getHealthLossCap(maxHealth: number, capRatio: number): number {
	return Math.floor(maxHealth * capRatio);
}

/**
 * Cap a health change so that no single loss takes more than the given share of the max health. Gains are left unchanged
 * @param healthDelta
 * @param maxHealth
 * @param capRatio Share of the max health a single loss can take
 */
export function capHealthLoss(healthDelta: number, maxHealth: number, capRatio: number): number {
	return Math.max(healthDelta, -getHealthLossCap(maxHealth, capRatio));
}

/**
 * Alert the report shows for the health of the player: low health first, otherwise a hint when a single loss can kill
 * @param health
 * @param maxHealth
 * @param lossCapRatio Share of the max health a single loss can take
 */
export function getHealthAlert(health: number, maxHealth: number, lossCapRatio: number): HealthAlert | null {
	if (health < maxHealth * RespawnConstants.LOW_HEALTH_ALERT_RATIO) {
		return HEALTH_ALERTS.LOW_HEALTH;
	}
	return health <= getHealthLossCap(maxHealth, lossCapRatio) ? HEALTH_ALERTS.ONE_HIT : null;
}

/**
 * Health of the player after /respawn
 * @param maxHealth
 */
export function getRespawnHealth(maxHealth: number): number {
	return Math.ceil(maxHealth * RespawnConstants.HEALTH_RESTORED_RATIO);
}

/**
 * Score lost at /respawn: a fixed amount growing with the level, never more than a share of the score
 * @param score
 * @param level
 */
export function getRespawnScoreLoss(score: number, level: number): number {
	const scoreLoss = RespawnConstants.SCORE_LOSS;
	return Math.min(scoreLoss.BASE + scoreLoss.PER_LEVEL * level, Math.round(score * scoreLoss.MAX_RATIO));
}

/**
 * Highest debt a player of this level can owe at the notary
 * @param level
 */
export function getDebtCap(level: number): number {
	const debtCap = RespawnConstants.DEBT_CAP;
	return Math.min(debtCap.BASE + debtCap.PER_SQUARED_LEVEL * level * level, debtCap.MAX);
}

/**
 * Price the blacksmiths charge for every upgrade level the item reached
 */
function getUpgradesPrice(item: RepairableItem): number {
	return UPGRADE_LEVELS
		.filter(level => level <= item.level)
		.reduce((total, level) => total + getUpgradePrice(level, item.rarity), 0);
}

/**
 * Money the enchanter charges for the enchantment of the item, without the reduction of the mage
 */
function getEnchantmentPrice(enchantmentId: string | null): number {
	const enchantment = enchantmentId ? ItemEnchantment.getById(enchantmentId) : null;
	return enchantment?.getEnchantmentCost(false).money ?? 0;
}

/**
 * Repair of an equipped item after a death: its value, plus the price of its upgrades and enchantment times the multiplier
 * @param item
 */
export function getRepairPrice(item: RepairableItem): number {
	return Math.round(item.value
		+ RespawnConstants.REPAIR_UPGRADES_AND_ENCHANTMENT_MULTIPLIER * (getUpgradesPrice(item) + getEnchantmentPrice(item.enchantmentId)));
}

/**
 * Repair bill of the equipped items after a death
 * @param items
 */
export function getRepairBill(items: RepairableItem[]): number {
	return items.reduce((total, item) => total + getRepairPrice(item), 0);
}

/**
 * Remember the bill of the equipment worn during a big event: a bill at least as high replaces the memory, a lower one
 * only replaces it once the remembered equipment was left aside during the number of big events of the memory
 * @param memory
 * @param currentBill Bill of the equipment worn during this big event
 */
export function rememberRepairBill(memory: RepairBillMemory, currentBill: number): RepairBillMemory {
	const bigEventsSince = memory.bigEventsSince + 1;
	if (currentBill >= memory.bill || bigEventsSince >= RespawnConstants.REPAIR_BILL_MEMORY_BIG_EVENTS) {
		return {
			bill: currentBill,
			bigEventsSince: 0
		};
	}
	return {
		bill: memory.bill,
		bigEventsSince
	};
}

/**
 * Pay a repair bill with the money carried, the rest becomes a debt at the notary. The part of the debt above the cap is erased
 * @param bill
 * @param wallet Money carried, debt already owed and the debt cap of the player
 * @param wallet.money
 * @param wallet.debt
 * @param wallet.debtCap
 */
export function settleRepairBill(bill: number, wallet: {
	money: number;
	debt: number;
	debtCap: number;
}): RepairBillSettlement {
	const paid = Math.min(bill, wallet.money);
	const owed = wallet.debt + bill - paid;
	const debt = Math.min(owed, Math.max(wallet.debtCap, wallet.debt));
	return {
		paid,
		debtAdded: debt - wallet.debt,
		debtErased: owed - debt,
		debt
	};
}
