import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { varyOutcomeAmount } from "../../../src/data/events/OutcomeVariation";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";

describe("varyOutcomeAmount", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	/** Lowest and highest amounts the draw can give */
	const boundsOf = (amount: number): [number, number] => {
		const draw = vi.spyOn(RandomUtils, "variationInt");
		draw.mockImplementationOnce(variation => -variation);
		const lowest = varyOutcomeAmount(amount);
		draw.mockImplementationOnce(variation => variation);
		return [lowest, varyOutcomeAmount(amount)];
	};

	it.each([
		[100, 80, 120],
		[-25, -30, -20],
		[-1000, -1200, -800],
		[-8, -9, -7],
		[5, 4, 6]
	])("varies %i between %i and %i, as much up as down", (amount, lowest, highest) => {
		expect(boundsOf(amount)).toEqual([lowest, highest]);
	});

	it.each([0, 1, -1, 4, -4])("leaves the tiny amount %i as it is", amount => {
		expect(boundsOf(amount)).toEqual([amount, amount]);
	});

	it("draws whole amounts within the bounds", () => {
		for (let i = 0; i < 200; i++) {
			const amount = varyOutcomeAmount(-25);
			expect(Number.isInteger(amount)).toBe(true);
			expect(amount).toBeGreaterThanOrEqual(-30);
			expect(amount).toBeLessThanOrEqual(-20);
		}
	});
});
