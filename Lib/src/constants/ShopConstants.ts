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
	 * price would be out of reach of the first or nothing to the second. In the game, the apothecary sizes up his
	 * customers (see the description of the shop)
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
		BASE_DAYS_OF_INCOME: 1.5,
		DAYS_OF_INCOME_PER_RECIPE_LEVEL: 0.25,
		PRICE_ROUNDING: 50,
		WEEKLY_LIMIT: 2
	};
}

export enum ShopCurrency {
	MONEY = "money",
	GEM = "gem"
}
