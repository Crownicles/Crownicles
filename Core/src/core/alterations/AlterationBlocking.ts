import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Millisecond } from "../../../../Lib/src/utils/TimeUtils";

/**
 * The effects a command accepts, as declared by its requirements
 */
export type AlterationRequirement = {
	allowedEffects: readonly Effect[];
	disallowedEffects: readonly Effect[];
};

/**
 * An alteration refusing a command, with the time it still lasts
 */
export type BlockingAlteration = {
	alteration: Effect;
	remainingTime: Millisecond;
};

function isRefusedBy(alteration: Effect, requirement: AlterationRequirement): boolean {
	if (requirement.disallowedEffects.includes(alteration)) {
		return true;
	}
	return requirement.allowedEffects.length > 0 && !requirement.allowedEffects.includes(alteration);
}

/**
 * The alteration of the player refusing a command, null when none does. Every slot is read here: this is the single
 * place deciding whether an alteration blocks a command
 * @param player
 * @param requirement
 * @param date
 */
export function findBlockingAlteration(player: Player, requirement: AlterationRequirement, date = new Date()): BlockingAlteration | null {
	const activity = player.getActivity(date);
	if (isRefusedBy(activity, requirement)) {
		return {
			alteration: activity,
			remainingTime: player.effectRemainingTime()
		};
	}

	// An affection refuses commands during its normal duration only, not while it waits for its trigger
	const remainingTime = player.affectionRemainingTime(date);
	const affection = remainingTime > 0 ? player.getAffection(date) : null;
	if (affection && isRefusedBy(affection, requirement)) {
		return {
			alteration: affection,
			remainingTime
		};
	}
	return null;
}
