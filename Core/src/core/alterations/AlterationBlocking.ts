import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Millisecond } from "../../../../Lib/src/utils/TimeUtils";
import { BlockableAction } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { AffectionRefusal } from "../../../../Lib/src/types/AlterationTypes";
import { getRefusingFlag } from "../../../../Lib/src/utils/AlterationBlockingUtils";

/**
 * What a command or an action of the report does, and the states refusing it, as declared by its requirements
 */
export type AlterationRequirement = {
	action: BlockableAction;

	// The states (not started, dead) refusing the command, whatever it does: they are kept in the activity column
	disallowedEffects?: readonly Effect[];
};

/**
 * An alteration refusing a command, with the time it still lasts
 */
export type BlockingAlteration = {
	alteration: Effect;
	remainingTime: Millisecond;

	// Why the affection refuses the action, for the sentence told
	affectionRefusal?: AffectionRefusal;
};

/**
 * Whether the state or the activity of the player refuses the requirement: a state when the command declares it, an
 * activity when its family refuses the action
 */
function isRefusedByActivity(activity: Effect, requirement: AlterationRequirement): boolean {
	return requirement.disallowedEffects?.includes(activity) === true || activity.refuses(requirement.action);
}

/**
 * The alteration of the player refusing a command, null when none does. Every slot is read here: this is the single
 * place deciding whether an alteration blocks a command. The activities refuse by their family, the affections by the
 * flags of their effects (see ACTIVITY_FAMILY_BLOCKS and AFFECTION_FLAG_BLOCKS)
 * @param player
 * @param requirement
 * @param date
 */
export function findBlockingAlteration(player: Player, requirement: AlterationRequirement, date = new Date()): BlockingAlteration | null {
	const activity = player.getActivity(date);
	if (isRefusedByActivity(activity, requirement)) {
		return {
			alteration: activity,
			remainingTime: player.effectRemainingTime()
		};
	}

	// An affection refuses commands during its normal duration only, not while it waits for its trigger
	const remainingTime = player.affectionRemainingTime(date);
	const affection = remainingTime > 0 ? player.getAffection(date) : null;

	// The effects a fusion left to the affection that replaced it refuse as its own
	const effects = affection ? player.getAffectionEffects(date) : null;
	const flag = effects ? getRefusingFlag(effects, requirement.action) : null;
	if (affection && flag) {
		return {
			alteration: affection,
			remainingTime,
			affectionRefusal: {
				flag,
				action: requirement.action
			}
		};
	}
	return null;
}
