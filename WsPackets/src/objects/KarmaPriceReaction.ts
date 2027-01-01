/** How a merchant changes a price for a player they have heard of. */
export const KARMA_PRICE_REACTIONS = {
	DISCOUNT: "discount", MARKUP: "markup"
} as const;
export type KarmaPriceReaction = typeof KARMA_PRICE_REACTIONS[keyof typeof KARMA_PRICE_REACTIONS];
