import {
	describe, expect, it
} from "vitest";
import {
	buildFightAffections, LOGGED_FIGHT_STARTING_STATES, readLoggedFighterAffection, toLoggedStartingState
} from "../../../src/core/database/logs/LogsFightAffections";
import {
	FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects
} from "../../../../Lib/src/types/FightAffection";
import { Effect } from "../../../../Lib/src/types/Effect";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";

const ALTERATION_NAMES = new Map([
	[3, Effect.FREEZING.id],
	[4, Effect.LOST.id]
]);

const FROZEN_SET: FighterAffectionEffects = {
	affectionId: Effect.FREEZING.id,
	startingState: {
		alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.FROZEN, outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
	},
	backgroundEffects: []
};

describe("toLoggedStartingState", () => {
	it("logs the starting state set, avoided, or none", () => {
		expect(toLoggedStartingState(FROZEN_SET)).toBe(LOGGED_FIGHT_STARTING_STATES.SET);
		expect(toLoggedStartingState({
			...FROZEN_SET,
			startingState: {
				alterationId: FightConstants.FIGHT_ACTIONS.ALTERATION.FROZEN, outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED
			}
		})).toBe(LOGGED_FIGHT_STARTING_STATES.AVOIDED);
		expect(toLoggedStartingState({
			affectionId: Effect.HURT.id, backgroundEffects: []
		})).toBe(LOGGED_FIGHT_STARTING_STATES.NONE);
	});
});

describe("readLoggedFighterAffection", () => {
	it("reads back the affection and the outcome of its starting state", () => {
		expect(readLoggedFighterAffection(ALTERATION_NAMES, {
			affectionId: 3, startingState: LOGGED_FIGHT_STARTING_STATES.SET
		})).toEqual(FROZEN_SET);
	});

	it("reads no affection for a fighter without one, an unknown id, or an affection doing nothing", () => {
		expect(readLoggedFighterAffection(ALTERATION_NAMES, {
			affectionId: null, startingState: null
		})).toBeUndefined();
		expect(readLoggedFighterAffection(ALTERATION_NAMES, {
			affectionId: 9, startingState: LOGGED_FIGHT_STARTING_STATES.SET
		})).toBeUndefined();
		expect(readLoggedFighterAffection(ALTERATION_NAMES, {
			affectionId: 4, startingState: LOGGED_FIGHT_STARTING_STATES.NONE
		})).toBeUndefined();
	});
});

describe("buildFightAffections", () => {
	it("gives the affections of the player and of its opponent, only those doing something", () => {
		expect(buildFightAffections(FROZEN_SET, undefined)).toEqual({ me: FROZEN_SET });
		expect(buildFightAffections(undefined, FROZEN_SET)).toEqual({ opponent: FROZEN_SET });
		expect(buildFightAffections(undefined, undefined)).toBeUndefined();
	});
});
