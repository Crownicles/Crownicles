import { Player } from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { TravelTime } from "../maps/TravelTime";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	snapshotAffection, tellFallenAffection
} from "../alterations/AffectionSheet";

/**
 * Alteration an outcome gives the player, with the time it lasts for the effects of custom duration
 */
export type LethalAlteration = {
	effect: Effect;
	lostTime: number;
};

/**
 * Keep the alteration of the outcome that killed the player for /respawn, instead of applying it over the death: the
 * death erases nothing, and is logged once. The death only replaces the activity: the affection of the player stays in
 * its slot, and the alteration kept here goes back to its own slot (activity or affection) at /respawn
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
 * Give back to the player the alteration memorized at their death, and forget it. An affection given back meets the one
 * the player kept through the death as any second affection does, and its sheet is told
 * @param player The player coming back to life, whose travel already started again
 * @param response
 * @returns The alteration given back, null when the lethal outcome had none
 */
export async function reapplyLethalAlterationUnderLock(player: Locked<Player>, response: CrowniclesPacket[]): Promise<LethalAlteration | null> {
	const effect = player.deathEffectId ? Effect.getById(player.deathEffectId) : null;
	const lostTime = player.deathEffectLostTime;
	player.deathEffectId = null;
	player.deathEffectLostTime = 0;
	await player.save();
	if (!effect) {
		return null;
	}
	const previous = snapshotAffection(player);
	await TravelTime.applyEffect(player, effect, lostTime, {
		reason: NumberChangeReason.RESPAWN, response
	});
	await tellFallenAffection(player, effect, response, previous);
	return {
		effect,
		lostTime
	};
}
