import {
	KARMA_PRICE_REACTIONS, KARMA_TIERS, KarmaConstants, KarmaPriceReaction, KarmaTier
} from "../constants/KarmaConstants";

/**
 * Keep a karma between its bounds
 */
export function clampKarma(karma: number): number {
	return Math.max(KarmaConstants.MIN, Math.min(KarmaConstants.MAX, karma));
}

/**
 * What people know of a player with this karma
 */
export function getKarmaTier(karma: number): KarmaTier {
	const { THRESHOLDS } = KarmaConstants;
	if (karma >= THRESHOLDS.LEGENDARY_MIN) {
		return KARMA_TIERS.LEGENDARY;
	}
	if (karma >= THRESHOLDS.BELOVED_MIN) {
		return KARMA_TIERS.BELOVED;
	}
	if (karma >= THRESHOLDS.WELL_KNOWN_MIN) {
		return KARMA_TIERS.WELL_KNOWN;
	}
	if (karma >= THRESHOLDS.WELL_REGARDED_MIN) {
		return KARMA_TIERS.WELL_REGARDED;
	}
	if (karma <= THRESHOLDS.WANTED_MAX) {
		return KARMA_TIERS.WANTED;
	}
	if (karma <= THRESHOLDS.ILL_FAMED_MAX) {
		return KARMA_TIERS.ILL_FAMED;
	}
	if (karma <= THRESHOLDS.DISTRUSTED_MAX) {
		return KARMA_TIERS.DISTRUSTED;
	}
	return KARMA_TIERS.UNKNOWN;
}

/**
 * What a travelling merchant does to the price for a player with this karma, without any reaction to a player whose reputation is not marked enough
 */
export function getMerchantKarmaPrice(karma: number): {
	multiplier: number; reaction?: KarmaPriceReaction;
} {
	const multiplier = KarmaConstants.MERCHANT_PRICE_MULTIPLIERS[getKarmaTier(karma)];
	if (multiplier === 1) {
		return { multiplier };
	}
	return {
		multiplier,
		reaction: multiplier < 1 ? KARMA_PRICE_REACTIONS.DISCOUNT : KARMA_PRICE_REACTIONS.MARKUP
	};
}
