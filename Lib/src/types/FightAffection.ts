/**
 * What became of the starting state an affection gives a fighter
 */
export const FIGHT_STARTING_STATE_OUTCOMES = {
	// The fighter starts the fight with the fight alteration of its affection
	SET: "set",

	// The weapon enchantment of the opposite element protected the fighter from it
	AVOIDED: "avoided"
} as const;

export type FightStartingStateOutcome = typeof FIGHT_STARTING_STATE_OUTCOMES[keyof typeof FIGHT_STARTING_STATE_OUTCOMES];

/**
 * The fight alteration an affection gives a fighter before the first turn
 */
export type FightStartingState = {
	alterationId: string;
	outcome: FightStartingStateOutcome;

	// The weapon enchantment that protected the fighter, when the starting state was avoided
	enchantmentId?: string;
};

/**
 * Effects of an affection lasting the whole fight, that no fight alteration expresses
 */
export const FIGHT_BACKGROUND_EFFECTS = {
	// The damages the fighter receives
	DAMAGE_TAKEN: "damageTaken",

	// The heals the fighter receives
	HEALING: "healing",

	ATTACK: "attack",
	DEFENSE: "defense",
	SPEED: "speed"
} as const;

export type FightBackgroundEffectId = typeof FIGHT_BACKGROUND_EFFECTS[keyof typeof FIGHT_BACKGROUND_EFFECTS];

/**
 * The stats a background effect modifies, shown in the status of each turn
 */
export const FIGHT_BACKGROUND_STATS = [
	FIGHT_BACKGROUND_EFFECTS.ATTACK,
	FIGHT_BACKGROUND_EFFECTS.DEFENSE,
	FIGHT_BACKGROUND_EFFECTS.SPEED
] as const;

export type FightBackgroundStat = typeof FIGHT_BACKGROUND_STATS[number];

export type FightBackgroundEffect = {
	effect: FightBackgroundEffectId;

	// Multiplier of the value during the whole fight (1.25: +25 %, 0.5: halved)
	multiplier: number;
};

/**
 * What the affection of a fighter does in a fight: its starting state and its background effects
 */
export type FighterAffectionEffects = {
	affectionId: string;
	startingState?: FightStartingState;
	backgroundEffects: FightBackgroundEffect[];

	// The weapon enchantment of the opposite element that softened the background effects (the frost aspect brings the fever down)
	softenedBy?: string;
};

/**
 * Part of an affection in a value of a fight action (damages raised, heal reduced)
 */
export type FightAffectionShare = {
	affectionId: string;
	multiplier: number;
};

/**
 * Part of the affections in the values of a fight action
 */
export type FightAffectionShares = {

	// The damages dealt, raised by the affection of the fighter taking them
	damages?: FightAffectionShare;

	// The energy recovered by the fighter, reduced by its affection
	energy?: FightAffectionShare;

	// The energy recovered by the opponent, reduced by its affection
	opponentEnergy?: FightAffectionShare;
};

/**
 * The stats of a fighter modified by the background effects of its affection, shown with the emoji of the affection
 */
export type FightAffectedStats = {
	affectionId: string;
	stats: FightBackgroundStat[];
};

/**
 * The starting state an affection gave a fighter, told in the history of the fight before the first turn
 */
export type FightAffectionStartingState = {
	affectionId: string;
	startingState: FightStartingState;
};

/**
 * The affections of the two fighters of a fight, from the point of view of one of them
 */
export type FightAffections = {
	me?: FighterAffectionEffects;
	opponent?: FighterAffectionEffects;
};
