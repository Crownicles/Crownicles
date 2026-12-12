import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ACTIVITY_EXITS, ALTERATION_END_CAUSES, ALTERATION_SLOTS, AlterationConstants, SET_OFF_REFUSALS, SetOffRefusal
} from "../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	asMilliseconds, Millisecond, millisecondsToHours
} from "../../../../Lib/src/utils/TimeUtils";
import { TravelTime } from "../maps/TravelTime";
import { Maps } from "../maps/Maps";
import {
	AlterationNotice, applyAffectionUnderLock, endAlterationUnderLock
} from "./PlayerAlterations";
import { applyAffectionToHealthChange } from "./AffectionHealth";

/**
 * The affection of a player once an activity was left early, with its normal end
 */
export type AffectionAfterExit = {
	affection: Effect;
	endDate: Date;
};

/**
 * Time left before the end of the activity of the player, 0 when it is over
 */
function activityTimeLeft(player: Player, date: Date): Millisecond {
	return asMilliseconds(Math.max(player.effectEndDate.valueOf() - date.valueOf(), 0));
}

/**
 * Whether the player can leave their current activity this way now
 */
function canLeaveActivity(player: Player, exit: typeof ACTIVITY_EXITS.FORCED_WAKE | typeof ACTIVITY_EXITS.SET_OFF, date: Date): boolean {
	return player.getActivity(date).allowsExit(exit);
}

function affectionAfterExit(player: Player, affection: Effect): AffectionAfterExit {
	return {
		affection,
		endDate: player.affectionEndDate ?? new Date()
	};
}

/**
 * How long the tiredness of a forced wake lasts: twice the sleep skipped
 * @param player - A sleeping player
 * @param date
 */
export function getForcedWakeTiredness(player: Player, date: Date): Millisecond {
	return asMilliseconds(activityTimeLeft(player, date) * AlterationConstants.TIRED_SKIPPED_SLEEP_MULTIPLIER);
}

/**
 * Wake the sleeping player up before the end of their sleep: the travel goes on right away, and the player is tired
 * for twice the sleep skipped, at least until the end of the next event. The sleep only gives back the health of the
 * time slept, and cures neither the drunkenness nor the dizziness: only its natural end does. A dead drunk character
 * woken up early stays drunk
 * @param player
 * @param notice
 * @returns the affection of the player once awake, null when the player is not asleep anymore
 */
export async function wakeUpUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<AffectionAfterExit | null> {
	const date = notice.date ?? new Date();
	if (!canLeaveActivity(player, ACTIVITY_EXITS.FORCED_WAKE, date)) {
		return null;
	}
	const tiredness = getForcedWakeTiredness(player, date);
	const wokenEarlyAs = Effect.getById(player.affectionId)?.fallsAsleep?.wokenEarlyAs;
	if (wokenEarlyAs) {
		await endAlterationUnderLock(player, {
			...notice,
			date,
			slot: ALTERATION_SLOTS.AFFECTION,
			cause: ALTERATION_END_CAUSES.REPLACED,
			remainingAffection: wokenEarlyAs
		});
	}
	const affection = await applyAffectionUnderLock(player, Effect.TIRED, {
		date,
		reason: NumberChangeReason.FORCED_WAKE,
		duration: tiredness
	});
	await endAlterationUnderLock(player, {
		...notice,
		date,
		slot: ALTERATION_SLOTS.ACTIVITY,
		cause: ALTERATION_END_CAUSES.FORCED_WAKE,
		reason: NumberChangeReason.FORCED_WAKE
	});
	return affectionAfterExit(player, affection);
}

/**
 * The cost of setting off again on sore feet
 */
export type SetOffCost = {

	// Health asked by the time of travel left, before the affection of the player
	nominalHealthCost: number;

	// Health the player actually loses, Fragile included
	healthCost: number;

	// Setting off never kills: the health of the player must exceed its cost
	canSetOff: boolean;
};

/**
 * Time of travel left to the destination, the remaining time of the activity excluded
 */
function travelTimeLeft(player: Player, date: Date): Millisecond {
	if (!Maps.isTravelling(player)) {
		return asMilliseconds(0);
	}
	const travel = TravelTime.getTravelDataSimplified(player, date);
	const tripDuration = travel.travelEndTime - travel.travelStartTime - travel.effectDuration;
	return asMilliseconds(Math.max(tripDuration - travel.playerTravelledTime, 0));
}

/**
 * What setting off again on sore feet costs now: health per hour of travel left to the destination, pro rata and
 * rounded up, then changed by the affection of the player like any health loss (Fragile). The same function gives the
 * cost shown on the button and the cost checked under the lock before it is paid
 * @param player
 * @param date
 */
export function computeSetOffCost(player: Player, date: Date): SetOffCost {
	const nominalHealthCost = Math.ceil(AlterationConstants.SET_OFF_HEALTH_COST_PER_HOUR * millisecondsToHours(travelTimeLeft(player, date)));
	const healthCost = -applyAffectionToHealthChange({
		amount: -nominalHealthCost,
		health: player.getHealth(),
		maxHealth: player.getMaxHealth(),
		affection: player.getAffectionOfHealthChange(null),
		reason: NumberChangeReason.SET_OFF
	}).amount;
	return {
		nominalHealthCost,
		healthCost,
		canSetOff: player.getHealth() > healthCost
	};
}

/**
 * Setting off again on sore feet, or why it was refused
 */
export type SetOffResult = {
	refusal: SetOffRefusal;
	cost?: SetOffCost;
} | {
	refusal?: undefined;
	healthLost: number;
	after: AffectionAfterExit;
};

/**
 * Set off again on sore feet: the travel goes on right away, the player loses the health of the travel left and is slow
 * for the time the sore feet still had to last, at least until the end of the next event. Refused, without any change,
 * when the health does not exceed the cost: it never kills
 * @param player
 * @param notice
 */
export async function setOffUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<SetOffResult> {
	const date = notice.date ?? new Date();
	if (!canLeaveActivity(player, ACTIVITY_EXITS.SET_OFF, date)) {
		return { refusal: SET_OFF_REFUSALS.NOT_SORE_FEET };
	}
	const cost = computeSetOffCost(player, date);
	if (!cost.canSetOff) {
		return {
			refusal: SET_OFF_REFUSALS.NOT_ENOUGH_HEALTH,
			cost
		};
	}
	const slowness = activityTimeLeft(player, date);
	await endAlterationUnderLock(player, {
		...notice,
		date,
		slot: ALTERATION_SLOTS.ACTIVITY,
		cause: ALTERATION_END_CAUSES.SET_OFF,
		reason: NumberChangeReason.SET_OFF
	});

	// Paid before the slowness arrives: the affection changing the cost is the one the cost was computed with
	const healthChange = await player.addHealth({
		amount: -cost.nominalHealthCost,
		response: notice.response,
		reason: NumberChangeReason.SET_OFF
	});
	const affection = await applyAffectionUnderLock(player, Effect.SLOW, {
		date,
		reason: NumberChangeReason.SET_OFF,
		duration: slowness
	});
	return {
		healthLost: -healthChange.applied,
		after: affectionAfterExit(player, affection)
	};
}
