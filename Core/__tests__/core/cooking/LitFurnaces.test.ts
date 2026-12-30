import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	getFurnaceDraw, getFurnaceWood, isFurnaceLit, keepFurnaceLit, lightFurnace, rememberFurnaceDraw
} from "../../../src/core/cooking/LitFurnaces";

const MINUTE_MS = 60_000;
const WOOD = {
	woodConsumed: true, woodMaterialId: 58
};
const DRAW = {
	furnacePosition: 3, daySeed: 12, stations: [null]
};

describe("lit furnaces", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.runAllTimers();
		vi.useRealTimers();
	});

	it("only burn for the player who lit them", () => {
		lightFurnace("cook", WOOD);
		expect(isFurnaceLit("cook")).toBe(true);
		expect(isFurnaceLit("neighbour")).toBe(false);
	});

	it("burn out after half an hour, counted from their last use", () => {
		lightFurnace("cook", WOOD);
		vi.advanceTimersByTime(29 * MINUTE_MS);
		keepFurnaceLit("cook");
		vi.advanceTimersByTime(29 * MINUTE_MS);
		expect(isFurnaceLit("cook")).toBe(true);
		vi.advanceTimersByTime(MINUTE_MS);
		expect(isFurnaceLit("cook")).toBe(false);
	});

	it("never light up without wood", () => {
		keepFurnaceLit("cook");
		rememberFurnaceDraw("cook", DRAW);
		expect(isFurnaceLit("cook")).toBe(false);
		expect(getFurnaceDraw("cook", DRAW.furnacePosition)).toBeUndefined();
	});

	it("keep their wood and their draw while they burn, and forget both once burnt out", () => {
		lightFurnace("cook", WOOD);
		rememberFurnaceDraw("cook", DRAW);
		keepFurnaceLit("cook");
		expect(getFurnaceWood("cook")).toEqual(WOOD);
		expect(getFurnaceDraw("cook", DRAW.furnacePosition)).toEqual(DRAW);
		expect(getFurnaceDraw("cook", DRAW.furnacePosition + 1)).toBeUndefined();
		vi.advanceTimersByTime(30 * MINUTE_MS);
		expect(getFurnaceWood("cook")).toBeUndefined();
		expect(getFurnaceDraw("cook", DRAW.furnacePosition)).toBeUndefined();
	});

	it("forget the former draw when lit again", () => {
		lightFurnace("cook", WOOD);
		rememberFurnaceDraw("cook", DRAW);
		lightFurnace("cook", WOOD);
		expect(getFurnaceDraw("cook", DRAW.furnacePosition)).toBeUndefined();
	});
});
