import {
	describe, expect, it
} from "vitest";
import {
	applyAffectionToHealthChange, computeSpreadHealthLoss, extraDamageOf
} from "../../../src/core/alterations/AffectionHealth";
import { Effect } from "../../../../Lib/src/types/Effect";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";

function change(amount: number, affection: Effect | null, reason = NumberChangeReason.BIG_EVENT, health = 40): ReturnType<typeof applyAffectionToHealthChange> {
	return applyAffectionToHealthChange({
		amount,
		health,
		maxHealth: 100,
		affection,
		reason
	});
}

describe("applyAffectionToHealthChange", () => {
	it("leaves the change of a player without affection", () => {
		expect(change(-10, null)).toEqual({ amount: -10 });
		expect(change(10, null)).toEqual({ amount: 10 });
	});

	it("makes a fragile player lose half more, rounded up", () => {
		expect(change(-10, Effect.HURT)).toEqual({
			amount: -15,
			share: {
				affectionId: Effect.HURT.id, nominal: -10, affected: -15
			}
		});
		expect(change(-5, Effect.INFECTED_WOUND).amount).toBe(-8);
		expect(change(-10, Effect.INJURED)).toEqual({
			amount: -15,
			share: {
				affectionId: Effect.INJURED.id, nominal: -10, affected: -15
			}
		});
	});

	it("does not change the heals of a fragile player nor the losses of a sick one", () => {
		expect(change(10, Effect.HURT)).toEqual({ amount: 10 });
		expect(change(-10, Effect.SICK)).toEqual({ amount: -10 });
	});

	it("only counts extra damage up to the HP the player could actually lose", () => {
		const { share } = change(-17, Effect.INFECTED_WOUND);
		expect(extraDamageOf({ applied: -20, share })).toEqual({ affectionId: Effect.INFECTED_WOUND.id, amount: 3 });
		expect(extraDamageOf({ applied: -17, share })).toBeUndefined();
		expect(extraDamageOf({ applied: -10, share })).toBeUndefined();
	});

	it("never treats a reduced heal as extra damage", () => {
		expect(extraDamageOf({ applied: 5, share: change(10, Effect.SICK).share })).toBeUndefined();
	});

	it("halves the heals of a sick player", () => {
		expect(change(40, Effect.SICK)).toEqual({
			amount: 20,
			share: {
				affectionId: Effect.SICK.id, nominal: 40, affected: 20
			}
		});

	});

	it("only attributes the missing heal to sickness, not the portion above max HP", () => {
		expect(change(53, Effect.SICK, NumberChangeReason.DRINK, 60).share).toEqual({
			affectionId: Effect.SICK.id, nominal: 40, affected: 27
		});
		expect(change(53, Effect.SICK, NumberChangeReason.DRINK, 90).share).toBeUndefined();
	});

	it("never heals an injured player past half of the max health", () => {
		expect(change(30, Effect.INJURED, NumberChangeReason.BIG_EVENT, 40).amount).toBe(10);
		expect(change(5, Effect.INJURED, NumberChangeReason.BIG_EVENT, 40)).toEqual({ amount: 5 });
		expect(change(5, Effect.INJURED, NumberChangeReason.BIG_EVENT, 60).amount).toBe(0);
	});

	it.each([
		NumberChangeReason.CLASS,
		NumberChangeReason.RESPAWN,
		NumberChangeReason.AFFECTION
	])("ignores the affection for the health changes of reason %i", reason => {
		expect(change(-10, Effect.HURT, reason)).toEqual({ amount: -10 });
		expect(change(40, Effect.SICK, reason)).toEqual({ amount: 40 });
	});

	it("leaves a change of 0", () => {
		expect(change(0, Effect.HURT)).toEqual({ amount: 0 });
	});
});

describe("computeSpreadHealthLoss", () => {
	it("loses the share of the total due by the elapsed time", () => {
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 0, elapsedRatio: 0.5, health: 50
		})).toEqual({
			loss: 5, totalLost: 5
		});
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 5, elapsedRatio: 0.79, health: 50
		})).toEqual({
			loss: 2, totalLost: 7
		});
	});

	it("never loses more than the total, nor before the start", () => {
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 4, elapsedRatio: 3, health: 50
		})).toEqual({
			loss: 6, totalLost: 10
		});
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 0, elapsedRatio: -1, health: 50
		})).toEqual({
			loss: 0, totalLost: 0
		});
	});

	it("never brings the player below 1 health, the share due being counted as lost", () => {
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 0, elapsedRatio: 1, health: 4
		})).toEqual({
			loss: 3, totalLost: 10
		});
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 0, elapsedRatio: 1, health: 1
		})).toEqual({
			loss: 0, totalLost: 10
		});
	});

	it("loses nothing when the share due is already lost", () => {
		expect(computeSpreadHealthLoss({
			totalLoss: 10, alreadyLost: 5, elapsedRatio: 0.5, health: 50
		})).toEqual({
			loss: 0, totalLost: 5
		});
	});
});
