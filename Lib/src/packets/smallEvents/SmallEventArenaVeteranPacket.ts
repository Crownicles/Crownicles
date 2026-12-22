import {
	PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { SmallEventPacket } from "./SmallEventPacket";
import { VeilQuestStepId } from "../../constants/VeilTalismanConstants";
import { QuestStepObjective } from "../../types/QuestProgress";

/**
 * What happens when the player meets Brann, the former champion of the arena
 */
export const ARENA_VETERAN_INTERACTIONS = {

	// His story, told in order during the first encounters
	INTRO: "intro",
	LEVEL_TOO_LOW: "levelTooLow",

	// He validates the previous task, if any, and entrusts the next one
	STEP_ENTRUSTED: "stepEntrusted",

	// The current task is not done yet
	REMINDER: "reminder",

	// The duel is next, but the player cannot fight now
	DUEL_FEAR: "duelFear",
	DUEL_EXHAUSTED: "duelExhausted",

	// The player has the talisman
	ADVICE: "advice"
} as const;

export type ArenaVeteranInteraction = typeof ARENA_VETERAN_INTERACTIONS[keyof typeof ARENA_VETERAN_INTERACTIONS];

export const ARENA_VETERAN_DUEL_OUTCOMES = {
	REFUSED: "refused",
	WON: "won",
	LOST: "lost"
} as const;

export type ArenaVeteranDuelOutcome = typeof ARENA_VETERAN_DUEL_OUTCOMES[keyof typeof ARENA_VETERAN_DUEL_OUTCOMES];

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventArenaVeteranPacket extends SmallEventPacket {
	interaction!: ArenaVeteranInteraction;

	/** Encounter telling the story, from 1, during the intro */
	introNumber?: number;

	/** Task entrusted, or still to do */
	stepId?: VeilQuestStepId;

	/** What the task takes, when it is counted */
	objectives?: QuestStepObjective[];

	/** Level of the player and tokens given as a consolation, when the level is too low */
	levelTooLow?: {
		playerLevel: number;
		tokens: number;
	};
}

/**
 * How the duel against the rival of Brann ended. The talisman is given with the victory
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class SmallEventArenaVeteranDuelPacket extends SmallEventPacket {
	outcome!: ArenaVeteranDuelOutcome;
}
