import { HealthAlert } from "../constants/RespawnConstants";

/**
 * Heals the player can reach soon: a healing potion they carry, an inn room or the bed of their home or apartment in
 * the city they are heading to, while the bed cooldown is over
 */
export type HealsInReach = {
	potion: boolean;
	inn: boolean;
	homeBed: boolean;
};

/**
 * Alert of the report when death threatens the player, with the heals in reach when their health is low
 */
export type HealthAlertData = {
	alert: HealthAlert;
	heals?: HealsInReach;
};
