import {
	describe, expect, it
} from "vitest";
import {
	getApothecaryRemedyPrice, getDailyIncome
} from "../../src/utils/ApothecaryUtils";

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
