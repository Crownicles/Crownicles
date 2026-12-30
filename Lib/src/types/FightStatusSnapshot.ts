import { FightAffectedStats } from "./FightAffection";

export type FightFighterSnapshot = {
	keycloakId?: string;
	monsterId?: string;

	/** State the fighter is in, absent when it is in none. */
	alteration?: string;
	glory?: number;
	stats: {
		power: number;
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
