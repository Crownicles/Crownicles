import {
	describe, expect, it
} from "vitest";
import { resolveSecondAffection } from "../../../src/core/alterations/SecondAffection";
import { Effect } from "../../../../Lib/src/types/Effect";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";

const MINUTE_MS = 60_000;

function timed(affection: Effect, minutes: number): {
	affection: Effect; duration: ReturnType<typeof asMilliseconds>;
} {
	return {
		affection,
		duration: asMilliseconds(minutes * MINUTE_MS)
	};
}

describe("resolveSecondAffection", () => {
	it("keeps the current affection when it lasts longer, extended by half of the new one", () => {
		expect(resolveSecondAffection(timed(Effect.SICK, 100), timed(Effect.SCARED, 15))).toEqual({
			affection: Effect.SICK,
			duration: 107.5 * MINUTE_MS,
			keepsCurrent: true
		});
	});

	it("takes the new affection when it lasts longer, extended by half of what remained of the current one", () => {
		expect(resolveSecondAffection(timed(Effect.SCARED, 10), timed(Effect.HURT, 300))).toEqual({
			affection: Effect.HURT,
			duration: 305 * MINUTE_MS,
			keepsCurrent: false
		});
	});

	it("keeps the current affection when both last as long", () => {
		expect(resolveSecondAffection(timed(Effect.HURT, 300), timed(Effect.HURT, 300))).toEqual({
			affection: Effect.HURT,
			duration: 450 * MINUTE_MS,
			keepsCurrent: true
		});
	});
});
