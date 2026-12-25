import { OwnedPet } from "./OwnedPet";
import { PetBasicInfo } from "./PetExpedition";
import { MaterialQuantity } from "./MaterialQuantity";
import { RecipeDisplay } from "./RecipeDisplay";

/** An island boss as it is announced before the player decides to face it. */
export type MonsterStats = {
	id: string; level: number; energy: number; attack: number; defense: number; speed: number;
};

/** What beating (or drawing with) an island boss brought back. */
export type MonsterReward = {
	money: number;
	moneyBlessingBonus?: number;
	experience: number;
	guildXp: number;
	guildPoints: number;
	petReaction?: {
		reactionType: string; loveDelta: number; petId: number; petSex: string; petNickname?: string;
	};
	materialLoot?: MaterialQuantity[];
	discoveredRecipe?: RecipeDisplay;

	/** Set when this win beats the best level the player's class had ever beaten this final boss at. */
	bossRecord?: BossRecord;
};

export type BossRecord = {
	monsterId: string;
	monsterLevel: number;
	classId: number;

	/** Absent the first time this class beats the boss. */
	previousLevel?: number;
};

/** What became of the state an affection starts the fight with: set, or avoided thanks to a weapon enchantment. */
export type FightStartingState = {
	alterationId: string;
	outcome: "set" | "avoided";
	enchantmentId?: string;
};

export type FightBackgroundEffect = {
	effect: "damageTaken" | "healing" | "attack" | "defense" | "speed";
	multiplier: number;
};

/** What the affection of a fighter does in a fight. */
export type FighterAffection = {
	affectionId: string;
	startingState?: FightStartingState;
	backgroundEffects: FightBackgroundEffect[];

	/** The weapon enchantment that softened the background effects. */
	softenedBy?: string;
};

export type FightAffectionShare = {
	affectionId: string;
	multiplier: number;
};

export type FightPlayerStats = {
	pet?: PetBasicInfo & { isOnExpedition: boolean };
	classId: number;
	fightRanking: { glory: number };
	energy: {
		value: number; max: number;
	};
	attack: number;
	defense: number;
	speed: number;
	breath: {
		base: number; max: number; regen: number;
	};
};
export type FightParticipant = {
	isSelf: boolean;
	name?: string;
	monsterId?: string;
	classId?: number;
	level?: number;

	/** A king guard, fought when the arena finds no opponent: it is no player. */
	isKingGuard?: boolean;

	/** Names the guard, as a key of `kingGuards:names`. */
	kingGuardId?: number;
};
export type FightFighterStats = {
	power: number; maxEnergy?: number; attack: number; defense: number; speed: number; breath: number; maxBreath: number; breathRegen: number;
};
export type FightFighter = FightParticipant & {
	glory?: number;
	alteration?: string;
	stats: FightFighterStats;

	/** Stats the affection of the fighter modifies during the whole fight. */
	affectedStats?: {
		affectionId: string;
		stats: ("attack" | "defense" | "speed")[];
	};
};
export type FightIntroduction = {
	fightId: string;
	initiator: FightParticipant;
	opponent: FightParticipant;
	initiatorActions: [string, number][];
	opponentActions: [string, number][];
	initiatorPet?: OwnedPet;
	opponentPet?: OwnedPet;
	initiatorAffection?: FighterAffection;
	opponentAffection?: FighterAffection;

	/** A friendly fight has no consequence: no reward, no glory, no energy lost, no fight history entry. */
	friendly?: boolean;

	/** Fighters above this level are fought at it (friendly fights). */
	levelCap?: number;
};
export type FightStatus = {
	fightId: string; numberOfTurn: number; maxNumberOfTurn: number; activeFighter: FightFighter; defendingFighter: FightFighter;
};
export type FightEffect = {
	newAlteration?: string;
	damages?: number;
	reflectedDamages?: number;
	attack?: number;
	defense?: number;
	speed?: number;
	breath?: number;
	energy?: number;

	/** Number of allies a monster summoned to attack. */
	summoning?: number;
};
export type FightLogEntry = {
	fightId: string;
	fighter: FightParticipant;
	fightActionId: string;
	usedFightActionId?: string;
	customMessage?: boolean;
	customMessageFail?: boolean;
	status?: string;
	pet?: OwnedPet;
	stateAfter?: FightStatus;
	fightActionEffectDealt?: FightEffect;
	fightActionEffectReceived?: FightEffect;

	/** Part of the affections in the values above. */
	affectionShares?: {
		damages?: FightAffectionShare;
		energy?: FightAffectionShare;
		opponentEnergy?: FightAffectionShare;
	};

	/** Before the first turn: the state an affection gives the fighter. `fightActionId` is then its alteration. */
	affectionStartingState?: {
		affectionId: string;
		startingState: FightStartingState;
	};
};
export type FightEnd = {
	winner: FightParticipant & {
		finalEnergy: number; maxEnergy: number;
	};
	loser: FightParticipant & {
		finalEnergy: number; maxEnergy: number;
	};

	/** The player lost by not choosing an action in time. Absent from an older server, and never said of the opponent. */
	outOfTime?: true;
	draw: boolean;
	turns: number;
};
export type FightRankingChange = FightParticipant & {
	oldGlory: number; newGlory: number; oldLeagueId: number; newLeagueId: number;
};
export type FightReward = {
	points: number;
	money: number;

	/** Part of the money the blessing of the kingdom added. */
	moneyBlessingBonus?: number;

	/** Only after a fight against a king guard. */
	kingGuard?: {
		id: number;
		sex: "m" | "f";
	};
	draw: boolean;
	won: boolean;

	/** Absent after a fight against a king guard: no glory is at stake. */
	player1?: FightRankingChange;
	player2?: FightRankingChange;
	petLoveChange?: {
		loveChange: number; reactionType: string; petId: number; petSex: string; petNickname: string | null;
	};
};
export const FIGHT_ERRORS = {
	ENERGY: "energy", NO_OPPONENT: "noOpponent", REFUSED: "refused", BUGGED: "bugged"
} as const;
export type FightError = typeof FIGHT_ERRORS[keyof typeof FIGHT_ERRORS];
export const FRIENDLY_FIGHT_ERRORS = {
	OPPONENT_NOT_FOUND: "opponentNotFound",
	SELF_FIGHT: "selfFight",
	OPPONENT_LEVEL_TOO_LOW: "opponentLevelTooLow"
} as const;
export type FriendlyFightError = typeof FRIENDLY_FIGHT_ERRORS[keyof typeof FRIENDLY_FIGHT_ERRORS];
