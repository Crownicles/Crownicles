import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	isFurnaceLit, keepFurnaceLit
} from "../../../src/core/cooking/LitFurnaces";

const MINUTE_MS = 60_000;

describe("lit furnaces", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.runAllTimers();
		vi.useRealTimers();
	});

	it("only burn for the player who lit them", () => {
		keepFurnaceLit("cook");
		expect(isFurnaceLit("cook")).toBe(true);
		expect(isFurnaceLit("neighbour")).toBe(false);
	});

	it("burn out after half an hour, counted from their last use", () => {
		keepFurnaceLit("cook");
		vi.advanceTimersByTime(29 * MINUTE_MS);
		keepFurnaceLit("cook");
		vi.advanceTimersByTime(29 * MINUTE_MS);
		expect(isFurnaceLit("cook")).toBe(true);
		vi.advanceTimersByTime(MINUTE_MS);
		expect(isFurnaceLit("cook")).toBe(false);
	});
});
