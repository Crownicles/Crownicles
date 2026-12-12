import { Player } from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { TravelTime } from "../maps/TravelTime";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";

/**
 * Alteration an outcome gives the player, with the time it lasts for the effects of custom duration
 */
export type LethalAlteration = {
	effect: Effect;
	lostTime: number;
};

/**
 * Keep the alteration of the outcome that killed the player for /respawn, instead of applying it over the death: the
 * death erases nothing, and is logged once.
 * With the two alteration slots of #5194, each slot of the lethal outcome gets its own memorized columns here
 * @param player The dead player
 * @param alteration The alteration of the lethal outcome, `Effect.NO_EFFECT` when it has none
 */
export async function memorizeLethalAlterationUnderLock(player: Locked<Player>, alteration: LethalAlteration): Promise<void> {
	const hasAlteration = alteration.effect !== Effect.NO_EFFECT;
	player.deathEffectId = hasAlteration ? alteration.effect.id : null;
	player.deathEffectLostTime = hasAlteration ? alteration.lostTime : 0;
	await player.save();
}

/**
 * Give back to the player the alteration memorized at their death, and forget it
 * @param player The player coming back to life, whose travel already started again
 * @returns The alteration given back, null when the lethal outcome had none
 */
export async function reapplyLethalAlterationUnderLock(player: Locked<Player>): Promise<LethalAlteration | null> {
	const effect = player.deathEffectId ? Effect.getById(player.deathEffectId) : null;
	const lostTime = player.deathEffectLostTime;
	player.deathEffectId = null;
	player.deathEffectLostTime = 0;
	await player.save();
	if (!effect) {
		return null;
	}
	await TravelTime.applyEffect(player, effect, lostTime, new Date(), NumberChangeReason.RESPAWN);
	return {
		effect,
		lostTime
	};
}
