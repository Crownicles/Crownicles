import {
	FIGHT_STARTING_STATE_OUTCOMES, FightAffections, FighterAffectionEffects, FightStartingStateOutcome
} from "../../../../../Lib/src/types/FightAffection";
import { rebuildFighterAffection } from "../../alterations/AffectionFight";
import type { Fighter } from "../../fights/fighter/Fighter";
import { LogsAlterations } from "./models/LogsAlterations";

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
 * The affection of a fighter as logged with the fight, null in every column without affection
 */
export type LoggedFighterAffection = {

	// Id of the affection in the alterations table
	affectionId: number | null;

	startingState: LoggedFightStartingState | null;

	// Whether the weapon of the opposite element softened the background effects of the affection
	affectionSoftened: boolean | null;
};

/**
 * The outcome of the starting state of the affection of a fighter, as logged
 * @param affection
 */
export function toLoggedStartingState(affection: FighterAffectionEffects): LoggedFightStartingState {
	return affection.startingState ? LOGGED_OUTCOMES[affection.startingState.outcome] : LOGGED_FIGHT_STARTING_STATES.NONE;
}

/**
 * The affection columns of the result of a fight between two players
 */
export type LoggedFightAffectionColumns = {
	fightInitiatorAffectionId: number | null;
	fightInitiatorStartingState: LoggedFightStartingState | null;
	fightInitiatorAffectionSoftened: boolean | null;
	player2AffectionId: number | null;
	player2StartingState: LoggedFightStartingState | null;
	player2AffectionSoftened: boolean | null;
};

/**
 * The affection of a fighter as logged with its fight: its id in the alterations table, the outcome of its starting state
 * and whether the weapon softened its background effects
 * @param fighter
 */
export async function getLoggedFighterAffection(fighter: Fighter): Promise<LoggedFighterAffection> {
	const affection = fighter.getAffection();
	if (!affection) {
		return {
			affectionId: null,
			startingState: null,
			affectionSoftened: null
		};
	}
	const [loggedAlteration] = await LogsAlterations.findOrCreate({
		where: { alteration: affection.affectionId }
	});
	return {
		affectionId: loggedAlteration.id,
		startingState: toLoggedStartingState(affection),
		affectionSoftened: affection.softenedBy !== undefined
	};
}

/**
 * The affections of the two fighters of a fight between players, as logged with its result
 * @param fightInitiator
 * @param player2
 */
export async function getLoggedFightAffectionColumns(fightInitiator: Fighter, player2: Fighter): Promise<LoggedFightAffectionColumns> {
	const fightInitiatorAffection = await getLoggedFighterAffection(fightInitiator);
	const player2Affection = await getLoggedFighterAffection(player2);
	return {
		fightInitiatorAffectionId: fightInitiatorAffection.affectionId,
		fightInitiatorStartingState: fightInitiatorAffection.startingState,
		fightInitiatorAffectionSoftened: fightInitiatorAffection.affectionSoftened,
		player2AffectionId: player2Affection.affectionId,
		player2StartingState: player2Affection.startingState,
		player2AffectionSoftened: player2Affection.affectionSoftened
	};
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
	return affectionId
		? rebuildFighterAffection(affectionId, fromLoggedStartingState(logged.startingState), logged.affectionSoftened === true) ?? undefined
		: undefined;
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
