import { FightAffectedStats } from "./FightAffection";

export type FightFighterSnapshot = {
	keycloakId?: string;
	monsterId?: string;
	classId?: number;
	level?: number;

	/** State the fighter is in, absent when it is in none. */
	alteration?: string;
	glory?: number;
	stats: {
		power: number;
		maxEnergy?: number;
		attack: number;
		defense: number;
		speed: number;
		breath: number;
		maxBreath: number;
		breathRegen: number;
	};

	/** Stats modified by the affection of the fighter during the whole fight. */
	affectedStats?: FightAffectedStats;
};

export type FightStatusSnapshot = {
	fightId: string;
	numberOfTurn: number;
	maxNumberOfTurn: number;
	activeFighter: FightFighterSnapshot;
	defendingFighter: FightFighterSnapshot;
};
