import {
	describe, expect, it
} from "vitest";
import {
	getApothecaryCustomerRank, getApothecaryRemedyPrice, getApothecaryWeeklyLimit, getDailyIncome
} from "../../src/utils/ApothecaryUtils";
import { APOTHECARY_CUSTOMER_RANKS } from "../../src/constants/ShopConstants";

describe("getDailyIncome", () => {
	it("follows the money a regular player earns: flat below the low level and above the high one, a straight line between", () => {
		expect(getDailyIncome(10)).toBe(700);
		expect(getDailyIncome(50)).toBe(700);
		expect(getDailyIncome(80)).toBe(2400);
		expect(getDailyIncome(110)).toBe(4100);
		expect(getDailyIncome(150)).toBe(4100);
	});
});

describe("getApothecaryRemedyPrice", () => {
	it("costs a few days of income, more for a harder recipe, rounded to fifty", () => {
		expect(getApothecaryRemedyPrice(30, 1)).toBe(1250);
		expect(getApothecaryRemedyPrice(30, 8)).toBe(2450);
		expect(getApothecaryRemedyPrice(110, 1)).toBe(7200);
		expect(getApothecaryRemedyPrice(110, 8)).toBe(14350);
	});
});

describe("getApothecaryCustomerRank", () => {
	it("serves the newcomers at the lowest price and the renowned adventurers at the highest", () => {
		expect([1, 49, 50, 79, 80, 109, 110, 200].map(getApothecaryCustomerRank)).toEqual([
			APOTHECARY_CUSTOMER_RANKS.NEWCOMER,
			APOTHECARY_CUSTOMER_RANKS.NEWCOMER,
			APOTHECARY_CUSTOMER_RANKS.ADVENTURER,
			APOTHECARY_CUSTOMER_RANKS.ADVENTURER,
			APOTHECARY_CUSTOMER_RANKS.VETERAN,
			APOTHECARY_CUSTOMER_RANKS.VETERAN,
			APOTHECARY_CUSTOMER_RANKS.RENOWNED,
			APOTHECARY_CUSTOMER_RANKS.RENOWNED
		]);
	});
});

describe("getApothecaryWeeklyLimit", () => {
	it("sells more remedies per week to a higher rank, and without limit to the renowned adventurers", () => {
		expect([30, 60, 90, 110].map(getApothecaryWeeklyLimit)).toEqual([2, 3, 4, Number.POSITIVE_INFINITY]);
	});
});
