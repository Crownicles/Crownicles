import {
	APOTHECARY_CUSTOMER_RANKS, APOTHECARY_WEEKLY_LIMITS, ApothecaryCustomerRank, ShopConstants
} from "../constants/ShopConstants";
import { ShopItemType } from "../constants/LogsConstants";
import { TimeConstants } from "../constants/TimeConstants";
import {
	COOKED_REMEDIES, CookedRemedy
} from "../constants/AlterationConstants";

/**
 * The shop item of each cooked remedy the apothecary sells
 */
export const APOTHECARY_REMEDY_SHOP_ITEMS: Readonly<Record<CookedRemedy, ShopItemType>> = {
	[COOKED_REMEDIES.HERBAL_TEA]: ShopItemType.REMEDY_HERBAL_TEA,
	[COOKED_REMEDIES.MOON_INFUSION]: ShopItemType.REMEDY_MOON_INFUSION,
	[COOKED_REMEDIES.HOT_SOUP]: ShopItemType.REMEDY_HOT_SOUP,
	[COOKED_REMEDIES.HEALING_BALM]: ShopItemType.REMEDY_HEALING_BALM
};

/**
 * Whether a shop item is a remedy of the apothecary
 * @param shopItem
 */
export function getApothecaryRemedy(shopItem: ShopItemType): CookedRemedy | undefined {
	return Object.values(COOKED_REMEDIES).find(remedy => APOTHECARY_REMEDY_SHOP_ITEMS[remedy] === shopItem);
}

export function isApothecaryRemedy(shopItem: ShopItemType): boolean {
	return getApothecaryRemedy(shopItem) !== undefined;
}

/**
 * Money a regular player earns per day at a level: the low income up to its level, the high income from its level, a
 * straight line between them
 * @param level
 */
export function getDailyIncome(level: number): number {
	const {
		LOW, HIGH
	} = ShopConstants.APOTHECARY.DAILY_INCOME;
	const progress = Math.min(1, Math.max(0, (level - LOW.LEVEL) / (HIGH.LEVEL - LOW.LEVEL)));
	return LOW.MONEY + (HIGH.MONEY - LOW.MONEY) * progress;
}

/**
 * Price of a remedy at the apothecary, independent of the cooking level of its recipe.
 * @param level - Level of the player
 * @param priceTier - Merchant price tier of the remedy
 */
export function getApothecaryRemedyPrice(level: number, priceTier: number): number {
	const {
		BASE_HOURS_OF_INCOME, HOURS_OF_INCOME_PER_RECIPE_LEVEL, PRICE_ROUNDING
	} = ShopConstants.APOTHECARY;
	const hours = BASE_HOURS_OF_INCOME + priceTier * HOURS_OF_INCOME_PER_RECIPE_LEVEL;
	return Math.round(getDailyIncome(level) * hours / TimeConstants.HOURS_IN_DAY / PRICE_ROUNDING) * PRICE_ROUNDING;
}

/**
 * Lowest level of each rank, from the highest rank
 */
const CUSTOMER_RANK_LEVELS: readonly {
	rank: ApothecaryCustomerRank; level: number;
}[] = [
	{
		rank: APOTHECARY_CUSTOMER_RANKS.RENOWNED, level: ShopConstants.APOTHECARY.DAILY_INCOME.HIGH.LEVEL
	},
	{
		rank: APOTHECARY_CUSTOMER_RANKS.VETERAN, level: ShopConstants.APOTHECARY.VETERAN_RANK_LEVEL
	},
	{
		rank: APOTHECARY_CUSTOMER_RANKS.ADVENTURER, level: ShopConstants.APOTHECARY.DAILY_INCOME.LOW.LEVEL
	}
];

/**
 * Rank the apothecary serves the player at: the newcomers pay the lowest price, the renowned adventurers the highest
 * @param level
 */
export function getApothecaryCustomerRank(level: number): ApothecaryCustomerRank {
	return CUSTOMER_RANK_LEVELS.find(rankLevel => level >= rankLevel.level)?.rank ?? APOTHECARY_CUSTOMER_RANKS.NEWCOMER;
}

/**
 * Remedies the apothecary sells the player per week at most, more for a higher rank and without limit (Infinity) for the
 * renowned adventurers
 * @param level
 */
export function getApothecaryWeeklyLimit(level: number): number {
	return APOTHECARY_WEEKLY_LIMITS[getApothecaryCustomerRank(level)];
}
