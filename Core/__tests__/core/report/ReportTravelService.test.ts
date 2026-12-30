import {
	describe, expect, it
} from "vitest";
import { calculateTokenCost } from "../../../src/core/report/ReportTravelService";
import { inheritedFromData } from "../../../src/core/alterations/AffectionSheet";
import { buildPlayer } from "../database/models/PlayerRowFixture";
import { Effect } from "../../../../Lib/src/types/Effect";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { TokensConstants } from "../../../../Lib/src/constants/TokensConstants";

const MINUTE_MS = 60_000;

describe("calculateTokenCost", () => {
	it.each([
		Effect.OCCUPIED,
		Effect.WORKING,
		Effect.FISHED,
		Effect.FEET_HURT
	])("skips the activity %s, one more token per started 20 minutes left", activity => {
		expect(calculateTokenCost(activity.id, asMilliseconds(30 * MINUTE_MS))).toEqual({
			canUseTokens: true,
			cost: TokensConstants.REPORT.BASE_COST + 2
		});
	});

	it.each([Effect.SLEEPING, Effect.JAILED, Effect.DEAD])("cannot skip %s", activity => {
		expect(calculateTokenCost(activity.id, asMilliseconds(30 * MINUTE_MS))).toEqual({ canUseTokens: false });
	});

	it("costs the base price without activity, or once the activity is over", () => {
		expect(calculateTokenCost(Effect.NO_EFFECT.id, asMilliseconds(30 * MINUTE_MS))).toEqual({
			canUseTokens: true,
			cost: TokensConstants.REPORT.BASE_COST
		});
		expect(calculateTokenCost(Effect.SLEEPING.id, asMilliseconds(0))).toEqual({
			canUseTokens: true,
			cost: TokensConstants.REPORT.BASE_COST
		});
	});

	it("caps the cost", () => {
		expect(calculateTokenCost(Effect.WORKING.id, asMilliseconds(600 * MINUTE_MS))).toEqual({
			canUseTokens: true,
			cost: TokensConstants.REPORT.MAX_COST
		});
	});
});

describe("inheritedFromData", () => {
	it("lists the fusions whose effects the affection kept, the most recent first", () => {
		expect(inheritedFromData(buildPlayer({
			affectionId: Effect.INFECTED_WOUND.id,
			affectionInheritedFrom: `${Effect.INJURED.id},${Effect.HYPOTHERMIA.id}`
		}))).toEqual({ inheritedFrom: [Effect.INJURED.id, Effect.HYPOTHERMIA.id] });
	});

	it("leaves the field out without inherited effects", () => {
		expect(inheritedFromData(buildPlayer({ affectionId: Effect.HURT.id }))).toEqual({});
	});
});
