export abstract class ShopConstants {
	static readonly RANDOM_ITEM_PRICE = 350;

	static readonly MAX_DAILY_POTION_BUYOUTS = 5;

	static readonly FULL_REGEN_PRICE = 3000;

	static readonly MONEY_MOUTH_BADGE_PRICE = 25000;

	static readonly MARKET_ANALYSIS_PRICE = 1000;

	static readonly DAILY_POTION_DISCOUNT_MULTIPLIER = 0.7;

	static readonly TOKEN_PRICE = 375;

	static readonly MAX_DAILY_TOKEN_BUYOUTS = 10;

	static readonly MAX_WEEKLY_TOKEN_BUYOUTS = 30;

	static readonly TOKEN_PURCHASE_AMOUNTS = [
		1,
		5,
		10
	];

	static readonly LUMBERJACK_PRICES = {
		COMMON: 10,
		UNCOMMON: 35
	};

	static readonly LUMBERJACK_AMOUNTS = [
		1,
		10,
		25,
		50
	];

	static readonly VETERINARIAN_PRICE = 3;

	static readonly VETERINARIAN_LOVE_POINTS_GAIN = 15;

	static readonly MATERIAL_MERCHANT_PRICE_PER_UNIT = 133;

	static readonly MATERIAL_MERCHANT_AMOUNTS = [
		10,
		15,
		30
	];

	static readonly MATERIAL_MERCHANT_DROP_RATES = {
		RARE_PROBABILITY: 0.1,
		UNCOMMON_PROBABILITY: 0.3,
		COMMON_PROBABILITY: 0.6
	};

	/**
	 * The apothecary sells the cooked remedies very expensive: a few days of the money the player earns, more for a
	 * remedy whose recipe is harder, so that cooking stays the cheaper way and the purchase is a sink of money.
	 * The price follows the income of the level so that a remedy weighs as much on a veteran as on a beginner: a fixed
	 * price would be out of reach of the first or nothing to the second. In the game, the price shows the rank of the
	 * customer, and the renowned adventurers of Boug-Coton insist on paying the highest one
	 */
	static readonly APOTHECARY = {
		// Money a regular player earns per day at these levels, measured for the debt cap of the death rework (#5189)
		DAILY_INCOME: {
			LOW: {
				LEVEL: 50,
				MONEY: 700
			},
			HIGH: {
				LEVEL: 110,
				MONEY: 4100
			}
		},

		// The customers are served at the newcomer rank below the low income level, then as adventurers, as veterans from this level, and as renowned adventurers from the high income level
		VETERAN_RANK_LEVEL: 80,
		BASE_DAYS_OF_INCOME: 1.5,
		DAYS_OF_INCOME_PER_RECIPE_LEVEL: 0.25,
		PRICE_ROUNDING: 50
	};
}

/**
 * Rank the apothecary serves a customer at, shown with the price of the remedies
 */
export const APOTHECARY_CUSTOMER_RANKS = {
	NEWCOMER: "newcomer",
	ADVENTURER: "adventurer",
	VETERAN: "veteran",
	RENOWNED: "renowned"
} as const;

export type ApothecaryCustomerRank = typeof APOTHECARY_CUSTOMER_RANKS[keyof typeof APOTHECARY_CUSTOMER_RANKS];

/**
 * Remedies the apothecary sells a customer per week at most, by rank: the renowned adventurers buy as many as they want
 */
export const APOTHECARY_WEEKLY_LIMITS: Readonly<Record<ApothecaryCustomerRank, number>> = {
	[APOTHECARY_CUSTOMER_RANKS.NEWCOMER]: 2,
	[APOTHECARY_CUSTOMER_RANKS.ADVENTURER]: 3,
	[APOTHECARY_CUSTOMER_RANKS.VETERAN]: 4,
	[APOTHECARY_CUSTOMER_RANKS.RENOWNED]: Number.POSITIVE_INFINITY
};

export enum ShopCurrency {
	MONEY = "money",
	GEM = "gem"
}
