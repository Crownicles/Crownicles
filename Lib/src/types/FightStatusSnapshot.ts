import { FightAffectedStats } from "./FightAffection";

export type FightFighterSnapshot = {
	keycloakId?: string;
	monsterId?: string;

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
