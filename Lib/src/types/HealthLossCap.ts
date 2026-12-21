/**
 * How much health a single loss can take from a player: a share of their max health
 */
export type HealthLossCap = {
	maxHealth: number;

	// Share of the max health a single loss can take
	capRatio: number;
};

/**
 * The health of a player, with the cap of a single loss
 */
export type CappedHealth = HealthLossCap & {
	health: number;
};
