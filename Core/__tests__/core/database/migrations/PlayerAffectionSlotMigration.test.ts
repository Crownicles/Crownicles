import {
	describe, expect, it
} from "vitest";
import { computeAffectionMove } from "../../../../src/core/database/game/migrations/090-player-affection-slot";

const NOW = Date.UTC(2026, 10, 21, 12);
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

type Row = Parameters<typeof computeAffectionMove>[0];

function row(values: Partial<Row>): Row {
	return {
		id: 1,
		effectId: "hurt",
		effectEndDate: new Date(NOW),
		effectDuration: 0,
		startTravelDate: new Date(0),
		insideCity: false,
		cityArrivalDate: null,
		...values
	};
}

/**
 * Time a travelling player has travelled, the period paused by the effect aside
 */
function travelled(startTravel: number, effectEnd: number, effectDurationMs: number): number {
	const effectStart = effectEnd - effectDurationMs;
	return Math.min(NOW, effectStart) - startTravel + Math.max(NOW - effectEnd, 0);
}

describe("computeAffectionMove", () => {
	it("keeps a running affection with its remaining time, and the travelled time of the player", () => {
		const effectEnd = NOW + HOUR_MS;
		const startTravel = NOW - 5 * HOUR_MS;

		const move = computeAffectionMove(row({
			effectEndDate: new Date(effectEnd),
			effectDuration: 300,
			startTravelDate: new Date(startTravel)
		}), NOW);

		expect(move.affection).toEqual({
			id: "hurt",
			startDate: new Date(effectEnd - 300 * MINUTE_MS),
			endDate: new Date(effectEnd)
		});
		expect(NOW - move.startTravelDate.valueOf()).toBe(travelled(startTravel, effectEnd, 300 * MINUTE_MS));
		expect(move.effectEndDate).toEqual(new Date(NOW));
	});

	it("drops an affection already over, without moving the player", () => {
		const effectEnd = NOW - HOUR_MS;
		const startTravel = NOW - 5 * HOUR_MS;

		const move = computeAffectionMove(row({
			effectEndDate: new Date(effectEnd),
			effectDuration: 120,
			startTravelDate: new Date(startTravel)
		}), NOW);

		expect(move.affection).toBeNull();
		expect(NOW - move.startTravelDate.valueOf()).toBe(travelled(startTravel, effectEnd, 120 * MINUTE_MS));
		expect(move.effectEndDate).toEqual(new Date(effectEnd));
	});

	it("only counts the part of the affection overlapping the travel", () => {
		const effectEnd = NOW + HOUR_MS;
		const startTravel = NOW - HOUR_MS;

		const move = computeAffectionMove(row({
			effectEndDate: new Date(effectEnd),
			effectDuration: 300,
			startTravelDate: new Date(startTravel)
		}), NOW);

		expect(move.startTravelDate).toEqual(new Date(NOW));
	});

	it("keeps the time a player staying in a city spent there outside the affection", () => {
		const effectEnd = NOW + 2 * HOUR_MS;
		const cityArrival = NOW - 2 * HOUR_MS;

		const move = computeAffectionMove(row({
			effectId: "sick",
			effectEndDate: new Date(effectEnd),
			effectDuration: 180,
			insideCity: 1,
			cityArrivalDate: new Date(cityArrival)
		}), NOW);

		expect(move.cityArrivalDate).toEqual(new Date(NOW - HOUR_MS));
		expect(move.startTravelDate).toEqual(new Date(0));
		expect(move.affection?.id).toBe("sick");
	});

	it("handles a row without effect duration", () => {
		const move = computeAffectionMove(row({
			effectEndDate: new Date(NOW + HOUR_MS),
			effectDuration: null,
			startTravelDate: new Date(NOW - HOUR_MS)
		}), NOW);

		expect(move.affection?.startDate).toEqual(new Date(NOW + HOUR_MS));
		expect(move.startTravelDate).toEqual(new Date(NOW - 2 * HOUR_MS));
	});
});
