import {
	FIGHT_STARTING_STATE_OUTCOMES, FightAffections, FighterAffectionEffects, FightStartingStateOutcome
} from "../../../../../Lib/src/types/FightAffection";
import { rebuildFighterAffection } from "../../alterations/AffectionFight";

/**
 * Outcome of the starting state of the affection of a fighter, as logged with the fight
 */
export const LOGGED_FIGHT_STARTING_STATES = {
	NONE: 0,
	SET: 1,
	AVOIDED: 2
} as const;

export type LoggedFightStartingState = typeof LOGGED_FIGHT_STARTING_STATES[keyof typeof LOGGED_FIGHT_STARTING_STATES];

const LOGGED_OUTCOMES: Record<FightStartingStateOutcome, LoggedFightStartingState> = {
	[FIGHT_STARTING_STATE_OUTCOMES.SET]: LOGGED_FIGHT_STARTING_STATES.SET,
	[FIGHT_STARTING_STATE_OUTCOMES.AVOIDED]: LOGGED_FIGHT_STARTING_STATES.AVOIDED
};

/**
 * The affection of a fighter as logged with the fight, null in both columns without affection
 */
export type LoggedFighterAffection = {

	// Id of the affection in the alterations table
	affectionId: number | null;

	startingState: LoggedFightStartingState | null;
};

/**
 * The outcome of the starting state of the affection of a fighter, as logged
 * @param affection
 */
export function toLoggedStartingState(affection: FighterAffectionEffects): LoggedFightStartingState {
	return affection.startingState ? LOGGED_OUTCOMES[affection.startingState.outcome] : LOGGED_FIGHT_STARTING_STATES.NONE;
}

function fromLoggedStartingState(logged: LoggedFightStartingState | null): FightStartingStateOutcome | null {
	return (Object.keys(LOGGED_OUTCOMES) as FightStartingStateOutcome[]).find(outcome => LOGGED_OUTCOMES[outcome] === logged) ?? null;
}

/**
 * What the affection of a fighter did in a logged fight, undefined when it had none or one doing nothing
 * @param alterationNames - The alterations by their id in the alterations table
 * @param logged
 */
export function readLoggedFighterAffection(alterationNames: ReadonlyMap<number, string>, logged: LoggedFighterAffection): FighterAffectionEffects | undefined {
	const affectionId = logged.affectionId === null ? undefined : alterationNames.get(logged.affectionId);
	return affectionId ? rebuildFighterAffection(affectionId, fromLoggedStartingState(logged.startingState)) ?? undefined : undefined;
}

/**
 * The affections of the two fighters of a logged fight, from the point of view of one of them. Undefined when neither
 * had one doing something
 * @param me
 * @param opponent
 */
export function buildFightAffections(me: FighterAffectionEffects | undefined, opponent?: FighterAffectionEffects): FightAffections | undefined {
	if (!me && !opponent) {
		return undefined;
	}
	return {
		...me ? { me } : {},
		...opponent ? { opponent } : {}
	};
}
