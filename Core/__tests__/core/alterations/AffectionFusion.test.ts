import {
	describe, expect, it
} from "vitest";
import {
	resolveAffectionArrival, TimedAffection
} from "../../../src/core/alterations/AffectionFusion";
import { Effect } from "../../../../Lib/src/types/Effect";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import {
	AFFECTION_FUSIONS, FUSION_DURATIONS
} from "../../../../Lib/src/constants/AffectionFusionConstants";
import { ALTERATION_SLOTS } from "../../../../Lib/src/constants/AlterationConstants";

const MINUTE_MS = 60_000;

const affections = Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION);

function timed(affection: Effect, minutes: number, inheritedFrom: Effect[] = []): TimedAffection {
	return {
		affection,
		duration: asMilliseconds(minutes * MINUTE_MS),
		inheritedFrom
	};
}

function minutes(milliseconds: number): number {
	return milliseconds / MINUTE_MS;
}

describe("resolveAffectionArrival: two affections", () => {
	it("gives the result of every pair of the table, in any order", () => {
		for (const fusion of AFFECTION_FUSIONS) {
			const [first, second] = fusion.parts;

			expect(resolveAffectionArrival(timed(first, 100), timed(second, 40)).affection, `${first.id} + ${second.id}`).toBe(fusion.result);
			expect(resolveAffectionArrival(timed(second, 100), timed(first, 40)).affection, `${second.id} + ${first.id}`).toBe(fusion.result);
		}
	});

	it("lasts as long as the longest of the two parts plus half of the other, starting now", () => {
		expect(resolveAffectionArrival(timed(Effect.SICK, 100), timed(Effect.HURT, 300))).toEqual({
			affection: Effect.INFECTED_WOUND,
			duration: 350 * MINUTE_MS,
			keepsCurrent: false,
			inheritedFrom: []
		});
		expect(minutes(resolveAffectionArrival(timed(Effect.HURT, 300), timed(Effect.SICK, 100)).duration)).toBe(350);
	});

	it("turns two drunkennesses into a dead drunk sleep followed by the dizziness", () => {
		const arrival = resolveAffectionArrival(timed(Effect.DRUNK, 200), timed(Effect.DRUNK, 240));

		expect(arrival.affection).toBe(Effect.DEAD_DRUNK);
		expect(minutes(arrival.duration)).toBe(Effect.DEAD_DRUNK.timeMinutes);
	});

	it("chases the fear with a whole new drunkenness, the liquid courage", () => {
		expect(resolveAffectionArrival(timed(Effect.DRUNK, 10), timed(Effect.SCARED, 15))).toEqual({
			affection: Effect.DRUNK,
			duration: Effect.DRUNK.timeMinutes * MINUTE_MS,
			keepsCurrent: false,
			inheritedFrom: []
		});
	});

	it("keeps the longest of two affections that do not combine, extended by half of the other one", () => {
		expect(resolveAffectionArrival(timed(Effect.SICK, 100), timed(Effect.SCARED, 15))).toEqual({
			affection: Effect.SICK,
			duration: 107.5 * MINUTE_MS,
			keepsCurrent: true,
			inheritedFrom: []
		});
		expect(resolveAffectionArrival(timed(Effect.SCARED, 10), timed(Effect.HURT, 300))).toEqual({
			affection: Effect.HURT,
			duration: 305 * MINUTE_MS,
			keepsCurrent: false,
			inheritedFrom: []
		});
	});

	it("never lets the tiredness of a forced wake or the slowness of a set off cure the current affection: it is prolonged by half of them", () => {
		expect(resolveAffectionArrival(timed(Effect.SICK, 60), timed(Effect.TIRED, 360))).toEqual({
			affection: Effect.SICK,
			duration: 240 * MINUTE_MS,
			keepsCurrent: true,
			inheritedFrom: []
		});
		expect(resolveAffectionArrival(timed(Effect.INJURED, 100, [Effect.HYPOTHERMIA]), timed(Effect.SLOW, 60))).toEqual({
			affection: Effect.INJURED,
			duration: 130 * MINUTE_MS,
			keepsCurrent: true,
			inheritedFrom: [Effect.HYPOTHERMIA]
		});
	});

	it("lets another affection take the place of the tiredness as usual, when it lasts longer", () => {
		expect(resolveAffectionArrival(timed(Effect.TIRED, 60), timed(Effect.SICK, 330)).affection).toBe(Effect.SICK);
	});

	it("keeps the current affection when both last as long", () => {
		const arrival = resolveAffectionArrival(timed(Effect.SLOW, 60), timed(Effect.LOST, 60));

		expect(arrival.affection).toBe(Effect.SLOW);
		expect(arrival.keepsCurrent).toBe(true);
	});
});

describe("resolveAffectionArrival: a fusion and an affection", () => {
	it("extends the fusion by half of one of its parts", () => {
		expect(resolveAffectionArrival(timed(Effect.FAMISHED, 60), timed(Effect.STARVING, 50))).toEqual({
			affection: Effect.FAMISHED,
			duration: 85 * MINUTE_MS,
			keepsCurrent: true,
			inheritedFrom: []
		});
	});

	it("keeps the fusion when the affection does not react with it, even a longer one", () => {
		const arrival = resolveAffectionArrival(timed(Effect.FAMISHED, 20, [Effect.WEAKENED]), timed(Effect.HURT, 300));

		expect(arrival).toEqual({
			affection: Effect.FAMISHED,
			duration: 310 * MINUTE_MS,
			keepsCurrent: true,
			inheritedFrom: [Effect.WEAKENED]
		});
	});

	it("keeps the fusion arriving on an affection it does not react with", () => {
		const arrival = resolveAffectionArrival(timed(Effect.LOST, 270), timed(Effect.INJURED, 660));

		expect(arrival.affection).toBe(Effect.INJURED);
		expect(arrival.keepsCurrent).toBe(false);
	});

	it("never makes a fusion lighter: a famished player falling sick stays famished", () => {
		expect(resolveAffectionArrival(timed(Effect.FAMISHED, 60), timed(Effect.SICK, 330)).affection).toBe(Effect.FAMISHED);
	});

	it("replaces the fusion by the result of the affection with one of its parts, which keeps the effects of the fusion", () => {
		expect(resolveAffectionArrival(timed(Effect.INJURED, 400), timed(Effect.SICK, 330))).toEqual({
			affection: Effect.INFECTED_WOUND,
			duration: 565 * MINUTE_MS,
			keepsCurrent: false,
			inheritedFrom: [Effect.INJURED]
		});
		expect(resolveAffectionArrival(timed(Effect.ASTRAY, 100), timed(Effect.SCARED, 15)).inheritedFrom).toEqual([Effect.ASTRAY]);
	});

	it("keeps what the replaced fusion kept itself", () => {
		const arrival = resolveAffectionArrival(timed(Effect.INJURED, 400, [Effect.HYPOTHERMIA]), timed(Effect.SICK, 330));

		expect(arrival.inheritedFrom).toEqual([Effect.INJURED, Effect.HYPOTHERMIA]);
	});

	it("keeps the effects of both fusions when a fusion falls on another one it reacts with", () => {
		const arrival = resolveAffectionArrival(timed(Effect.FEVERISH, 100), timed(Effect.INJURED, 660));

		expect(arrival.affection).toBe(Effect.INFECTED_WOUND);
		expect(arrival.inheritedFrom).toEqual([Effect.FEVERISH, Effect.INJURED]);
	});

	it("relieves the terror with a whole new drunkenness, without keeping anything of it", () => {
		expect(resolveAffectionArrival(timed(Effect.TERRIFIED, 200, [Effect.ASTRAY]), timed(Effect.DRUNK, 240))).toEqual({
			affection: Effect.DRUNK,
			duration: Effect.DRUNK.timeMinutes * MINUTE_MS,
			keepsCurrent: false,
			inheritedFrom: []
		});
	});

	it("keeps the current fusion when another fusion it does not react with arrives: never a third floor", () => {
		const arrival = resolveAffectionArrival(timed(Effect.HYPOTHERMIA, 30), timed(Effect.FAMISHED, 75));

		expect(arrival.affection).toBe(Effect.HYPOTHERMIA);
		expect(arrival.keepsCurrent).toBe(true);
	});
});

describe("resolveAffectionArrival: the rules of every pair", () => {
	const pairs = affections.flatMap(first => affections
		.filter(second => !(first.isFusion && second.isFusion))
		.map(second => [first, second] as const));

	it("gives the same affection in any order, but for an affection coming from a choice of the player, which always yields", () => {
		for (const [first, second] of pairs.filter(pair => !pair.some(affection => affection.yieldsToCurrentAffection))) {
			const oneWay = resolveAffectionArrival(timed(first, 100), timed(second, 37));
			const otherWay = resolveAffectionArrival(timed(second, 37), timed(first, 100));

			expect(otherWay.affection, `${first.id} + ${second.id}`).toBe(oneWay.affection);
			expect(otherWay.duration, `${first.id} + ${second.id}`).toBe(oneWay.duration);
			expect(otherWay.inheritedFrom, `${first.id} + ${second.id}`).toEqual(oneWay.inheritedFrom);
		}
	});

	it("never lasts less than either of its parts, but for the durations fixed by the table", () => {
		const fixed = new Set(AFFECTION_FUSIONS
			.filter(fusion => fusion.duration === FUSION_DURATIONS.RESULT)
			.map(({ result }) => result));
		for (const [first, second] of pairs) {
			const arrival = resolveAffectionArrival(timed(first, 100), timed(second, 37));
			if (!fixed.has(arrival.affection)) {
				expect(minutes(arrival.duration), `${first.id} + ${second.id}`).toBeGreaterThanOrEqual(100);
			}
		}
	});

	it("only keeps the effects of fusions, never of the result itself", () => {
		for (const [first, second] of pairs) {
			const arrival = resolveAffectionArrival(timed(first, 100), timed(second, 37));

			expect(arrival.inheritedFrom.every(inherited => inherited.isFusion && inherited !== arrival.affection), `${first.id} + ${second.id}`).toBe(true);
		}
	});
});
