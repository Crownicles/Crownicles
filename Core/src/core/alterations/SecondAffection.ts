import { Effect } from "../../../../Lib/src/types/Effect";
import {
	asMilliseconds, Millisecond
} from "../../../../Lib/src/utils/TimeUtils";
import { AlterationConstants } from "../../../../Lib/src/constants/AlterationConstants";

/**
 * An affection with the time it still has to last
 */
export type TimedAffection = {
	affection: Effect;
	duration: Millisecond;
};

/**
 * What the affection slot holds once a second affection arrived
 */
export type SecondAffectionResolution = TimedAffection & {

	// Whether the affection already in the slot stays (its start and its spread health loss go on)
	keepsCurrent: boolean;
};

/**
 * Resolve the arrival of a second affection on a player who already has one: the longest of the two stays, extended
 * by half of the other one. This is the single place deciding what two affections give: the fusions replace it
 * @param current - The affection of the player, with its remaining time
 * @param incoming - The affection arriving, with its full duration
 */
export function resolveSecondAffection(current: TimedAffection, incoming: TimedAffection): SecondAffectionResolution {
	const keepsCurrent = current.duration >= incoming.duration;
	const [longest, other] = keepsCurrent ? [current, incoming] : [incoming, current];
	return {
		affection: longest.affection,
		duration: asMilliseconds(Math.round(longest.duration + other.duration * AlterationConstants.SECOND_AFFECTION_EXTENSION_RATIO)),
		keepsCurrent
	};
}
