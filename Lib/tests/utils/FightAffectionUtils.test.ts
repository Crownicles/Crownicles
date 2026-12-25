import {
	describe, expect, it
} from "vitest";
import {
	actsInFight, getFightAffectedStats, getFightAffectionShare, getFightBackgroundEffects, getFightBackgroundMultiplier
} from "../../src/utils/FightAffectionUtils";
import { Effect } from "../../src/types/Effect";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects
} from "../../src/types/FightAffection";
import { AlterationConstants } from "../../src/constants/AlterationConstants";

const DRUNK_IN_FIGHT: FighterAffectionEffects = {
	affectionId: "drunk",
	backgroundEffects: [
		{
			effect: FIGHT_BACKGROUND_EFFECTS.ATTACK, multiplier: 1.05
		},
		{
			effect: FIGHT_BACKGROUND_EFFECTS.DEFENSE, multiplier: 0.7
		}
	]
};

const INFECTED_IN_FIGHT: FighterAffectionEffects = {
	affectionId: "infectedWound",
	backgroundEffects: [
		{
			effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: 1.25
		},
		{
			effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.5
		}
	]
};

describe("getFightBackgroundEffects", () => {
	it("raises the damages a fragile fighter takes", () => {
		expect(getFightBackgroundEffects(Effect.HURT.effects)).toEqual([{
			effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN,
			multiplier: AlterationConstants.FRAGILE_FIGHT_DAMAGE_TAKEN_MULTIPLIER
		}]);
	});

	it("reduces the heals of a sick fighter as outside the fights", () => {
		expect(getFightBackgroundEffects(Effect.SICK.effects)).toEqual([{
			effect: FIGHT_BACKGROUND_EFFECTS.HEALING,
			multiplier: AlterationConstants.SICK_HEALING_MULTIPLIER
		}]);
	});

	it("changes the attack and the defense of a drunk fighter", () => {
		expect(getFightBackgroundEffects(Effect.DRUNK.effects)).toEqual(DRUNK_IN_FIGHT.backgroundEffects);
	});

	it("changes the speed declared by a fight multiplier, and leaves out a multiplier of 1", () => {
		expect(getFightBackgroundEffects({
			fight: {
				speedMultiplier: 0.5, attackMultiplier: 1
			}
		})).toEqual([{
			effect: FIGHT_BACKGROUND_EFFECTS.SPEED, multiplier: 0.5
		}]);
	});

	it("gives no background effect to an affection with a starting state only, nor to a lost player", () => {
		expect(getFightBackgroundEffects(Effect.BURNING.effects)).toEqual([]);
		expect(getFightBackgroundEffects(Effect.LOST.effects)).toEqual([]);
	});
});

describe("getFightBackgroundMultiplier", () => {
	it("gives the multiplier of the background effect, 1 for the others and without affection", () => {
		expect(getFightBackgroundMultiplier(DRUNK_IN_FIGHT, FIGHT_BACKGROUND_EFFECTS.DEFENSE)).toBe(0.7);
		expect(getFightBackgroundMultiplier(DRUNK_IN_FIGHT, FIGHT_BACKGROUND_EFFECTS.SPEED)).toBe(1);
		expect(getFightBackgroundMultiplier(null, FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN)).toBe(1);
	});

	it("multiplies the background effects acting on the same value", () => {
		expect(getFightBackgroundMultiplier({
			affectionId: "starving",
			backgroundEffects: [
				{
					effect: FIGHT_BACKGROUND_EFFECTS.SPEED, multiplier: 0.5
				},
				{
					effect: FIGHT_BACKGROUND_EFFECTS.SPEED, multiplier: 0.8
				}
			]
		}, FIGHT_BACKGROUND_EFFECTS.SPEED)).toBe(0.4);
	});
});

describe("getFightAffectionShare", () => {
	it("tells the affection and its multiplier when it changes the value", () => {
		expect(getFightAffectionShare(INFECTED_IN_FIGHT, FIGHT_BACKGROUND_EFFECTS.HEALING)).toEqual({
			affectionId: "infectedWound", multiplier: 0.5
		});
	});

	it("tells nothing when the affection does not change the value, or without affection", () => {
		expect(getFightAffectionShare(INFECTED_IN_FIGHT, FIGHT_BACKGROUND_EFFECTS.ATTACK)).toBeUndefined();
		expect(getFightAffectionShare(null, FIGHT_BACKGROUND_EFFECTS.HEALING)).toBeUndefined();
	});
});

describe("getFightAffectedStats", () => {
	it("lists the stats the affection modifies, not its damages nor its heals", () => {
		expect(getFightAffectedStats(DRUNK_IN_FIGHT)).toEqual({
			affectionId: "drunk", stats: ["attack", "defense"]
		});
		expect(getFightAffectedStats(INFECTED_IN_FIGHT)).toBeUndefined();
		expect(getFightAffectedStats(null)).toBeUndefined();
	});
});

describe("actsInFight", () => {
	it("shows an affection with a starting state, set or avoided, or a background effect", () => {
		expect(actsInFight({
			affectionId: "burning",
			startingState: {
				alterationId: "burned", outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED, enchantmentId: "frozenDamage1"
			},
			backgroundEffects: []
		})).toBe(true);
		expect(actsInFight(DRUNK_IN_FIGHT)).toBe(true);
	});

	it("hides an affection doing nothing in the fight, and no affection", () => {
		expect(actsInFight({
			affectionId: "lost", backgroundEffects: []
		})).toBe(false);
		expect(actsInFight(null)).toBe(false);
		expect(actsInFight(undefined)).toBe(false);
	});
});
