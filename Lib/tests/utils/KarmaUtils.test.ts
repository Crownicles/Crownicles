import {
	describe, expect, it
} from "vitest";
import {
	clampKarma, getKarmaTier, getMerchantKarmaPrice
} from "../../src/utils/KarmaUtils";
import { KARMA_TIERS } from "../../src/constants/KarmaConstants";

describe("clampKarma", () => {
	it.each([
		[101, 100],
		[100, 100],
		[99, 99],
		[0, 0],
		[-99, -99],
		[-100, -100],
		[-101, -100]
	])("keeps a karma of %i at %i", (karma, expected) => {
		expect(clampKarma(karma)).toBe(expected);
	});
});

describe("getKarmaTier", () => {
	it.each([
		[100, KARMA_TIERS.LEGENDARY],
		[99, KARMA_TIERS.BELOVED],
		[80, KARMA_TIERS.BELOVED],
		[79, KARMA_TIERS.WELL_KNOWN],
		[50, KARMA_TIERS.WELL_KNOWN],
		[49, KARMA_TIERS.UNKNOWN],
		[0, KARMA_TIERS.UNKNOWN],
		[-29, KARMA_TIERS.UNKNOWN],
		[-30, KARMA_TIERS.ILL_FAMED],
		[-49, KARMA_TIERS.ILL_FAMED],
		[-50, KARMA_TIERS.WANTED],
		[-100, KARMA_TIERS.WANTED]
	])("a karma of %i is the tier %s", (karma, tier) => {
		expect(getKarmaTier(karma)).toBe(tier);
	});
});

describe("getMerchantKarmaPrice", () => {
	it.each([
		[80, 0.8],
		[50, 0.9]
	])("lowers the price for a karma of %i", (karma, multiplier) => {
		expect(getMerchantKarmaPrice(karma)).toEqual({
			multiplier, reaction: "discount"
		});
	});

	it.each([
		[-30, 1.15],
		[-50, 1.3]
	])("raises the price for a karma of %i", (karma, multiplier) => {
		expect(getMerchantKarmaPrice(karma)).toEqual({
			multiplier, reaction: "markup"
		});
	});

	it("does not react to a player nobody knows", () => {
		expect(getMerchantKarmaPrice(0)).toEqual({ multiplier: 1 });
	});
});
