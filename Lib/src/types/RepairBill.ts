import { ItemRarity } from "../constants/ItemConstants";

/**
 * An equipped item, as the repair bill of a death counts it
 */
export type RepairableItem = {

	// Resale value of the item
	value: number;
	rarity: ItemRarity;

	// Upgrade level, 0 to 5
	level: number;
	enchantmentId: string | null;
};

/**
 * How a repair bill is paid: with the money carried first, the rest becomes a debt at the notary, capped
 */
export type RepairBillSettlement = {
	paid: number;
	debtAdded: number;
	debtErased: number;
	debt: number;
};
