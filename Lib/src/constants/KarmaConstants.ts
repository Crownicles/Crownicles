/**
 * What people know of a player, from their karma. The thresholds are the ones of the big events outcomes, except the two
 * tiers around the unknown one: they only tell the player which way their reputation leans. The unknown tier is about
 * their conduct, not their fame: a famous player may be there, so its texts say that opinions are neutral
 */
export const KARMA_TIERS = {
	LEGENDARY: "legendary",
	BELOVED: "beloved",
	WELL_KNOWN: "wellKnown",
	WELL_REGARDED: "wellRegarded",
	UNKNOWN: "unknown",
	DISTRUSTED: "distrusted",
	ILL_FAMED: "illFamed",
	WANTED: "wanted"
} as const;

export type KarmaTier = typeof KARMA_TIERS[keyof typeof KARMA_TIERS];

/**
 * How a merchant changes a price for a player they have heard of
 */
export const KARMA_PRICE_REACTIONS = {
	DISCOUNT: "discount",
	MARKUP: "markup"
} as const;

export type KarmaPriceReaction = typeof KARMA_PRICE_REACTIONS[keyof typeof KARMA_PRICE_REACTIONS];

export abstract class KarmaConstants {
	/**
	 * Bounds of the karma, included, so that a player can always change what people think of them
	 */
	static readonly MIN = -100;

	static readonly MAX = 100;

	/**
	 * Bounds of the tiers, included: a minimum for the good ones, a maximum for the bad ones
	 */
	static readonly THRESHOLDS = {
		LEGENDARY_MIN: 100,
		BELOVED_MIN: 80,
		WELL_KNOWN_MIN: 50,
		WELL_REGARDED_MIN: 10,
		DISTRUSTED_MAX: -10,
		ILL_FAMED_MAX: -30,
		WANTED_MAX: -50
	};

	/**
	 * Karma won or lost by the moral choices of the small events
	 */
	static readonly SMALL_EVENT_CHANGES = {
		ALTAR_CONTRIBUTION: 1,
		BAD_PET_SHARED_FOOD: 1,
		BAD_PET_PROTECTION: 1,
		PET_FOOD_SEARCH: 1,
		LOTTERY_BLUFF: -1,
		COIN_GIVEN: 1
	};

	/**
	 * Price multipliers of the travelling merchants. The one of the `shop` small event already sells below the resale price
	 * without any karma: the discount slightly raises that gain, limited to the single item of a random encounter
	 */
	static readonly MERCHANT_PRICE_MULTIPLIERS: Readonly<Record<KarmaTier, number>> = {
		[KARMA_TIERS.LEGENDARY]: 0.8,
		[KARMA_TIERS.BELOVED]: 0.8,
		[KARMA_TIERS.WELL_KNOWN]: 0.9,
		[KARMA_TIERS.WELL_REGARDED]: 1,
		[KARMA_TIERS.UNKNOWN]: 1,
		[KARMA_TIERS.DISTRUSTED]: 1,
		[KARMA_TIERS.ILL_FAMED]: 1.15,
		[KARMA_TIERS.WANTED]: 1.3
	};
}
