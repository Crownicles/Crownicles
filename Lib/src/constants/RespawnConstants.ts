import { AlterationConstants } from "./AlterationConstants";

/**
 * Alerts the report shows when the health of the player makes death a threat
 */
export const HEALTH_ALERTS = {
	// Below LOW_HEALTH_ALERT_RATIO of the max health: the report lists the heals in reach
	LOW_HEALTH: "lowHealth",

	// Health within the cap of a single loss: one hit can kill
	ONE_HIT: "oneHit"
} as const;

export type HealthAlert = typeof HEALTH_ALERTS[keyof typeof HEALTH_ALERTS];

export abstract class RespawnConstants {
	/**
	 * Share of the max health given back by /respawn right after the death
	 */
	static readonly HEALTH_RESTORED_RATIO = 0.3;

	/**
	 * Share of the max health /respawn gives back on top of HEALTH_RESTORED_RATIO per hour spent down: the pace of the
	 * sleep, so that staying down is never better than sleeping alive
	 */
	static readonly CONVALESCENCE_HEALTH_RATIO_PER_HOUR = AlterationConstants.SLEEP_HEALTH_RATIO_PER_HOUR;

	/**
	 * Score lost at /respawn: BASE + PER_LEVEL × level, never more than MAX_RATIO of the score
	 */
	static readonly SCORE_LOSS = {
		BASE: 900,
		PER_LEVEL: 75,
		MAX_RATIO: 0.1
	};

	/**
	 * Repair of an equipped item: its value plus MULTIPLIER × (the blacksmith price of its upgrades + the enchanter price of its enchantment).
	 * The multiplier makes up for the materials and gems, not counted
	 */
	static readonly REPAIR_UPGRADES_AND_ENCHANTMENT_MULTIPLIER = 2.5;

	/**
	 * Number of big events the repair bills of the worn equipment are remembered for: a death bills the highest of them
	 */
	static readonly REPAIR_BILL_MEMORY_BIG_EVENTS = 5;

	/**
	 * Highest debt at the notary: min(BASE + PER_SQUARED_LEVEL × level², MAX). The excess is erased
	 */
	static readonly DEBT_CAP = {
		BASE: 12000,
		PER_SQUARED_LEVEL: 4,
		MAX: 100000
	};

	/**
	 * No single health loss exceeds this share of the max health
	 */
	static readonly HEALTH_LOSS_CAP_RATIO = 0.6;

	/**
	 * Cap of a single health loss while the player is fragile (wired with the rework of the alterations, #5194)
	 */
	static readonly FRAGILE_HEALTH_LOSS_CAP_RATIO = 0.9;

	/**
	 * Below this share of the max health, the report alerts the player and lists the heals in reach
	 */
	static readonly LOW_HEALTH_ALERT_RATIO = 0.3;
}
