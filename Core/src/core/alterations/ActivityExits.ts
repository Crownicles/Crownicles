import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ACTIVITY_EXITS, ALTERATION_END_CAUSES, ALTERATION_REMEDIES, ALTERATION_SLOTS, AlterationConstants, SET_OFF_REFUSALS, SetOffRefusal
} from "../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	asMilliseconds, Millisecond, millisecondsToHours, millisecondsToMinutes
} from "../../../../Lib/src/utils/TimeUtils";
import { TravelTime } from "../maps/TravelTime";
import { Maps } from "../maps/Maps";
import {
	AlterationNotice, applyAffectionUnderLock, cureAffectionUnderLock, endAffectionIfDueUnderLock, endAlterationUnderLock
} from "./PlayerAlterations";
import {
	snapshotAffection, tellFallenAffection
} from "./AffectionSheet";
import { getNextBedAvailableAt } from "../utils/BedUtils";
import {
	applyAffectionToHealthChange, extraDamageOf
} from "./AffectionHealth";
import type { ExtraDamage } from "../../../../Lib/src/types/AlterationTypes";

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
 * How long the slowness of setting off again on sore feet lasts: the time the sore feet still had to last
 * @param player - A player with sore feet
 * @param date
 */
export function getSetOffSlowness(player: Player, date: Date): Millisecond {
	return activityTimeLeft(player, date);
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
	const previous = snapshotAffection(player, date);
	const wokenEarlyAs = player.getAffection(date)?.fallsAsleep?.wokenEarlyAs;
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
		response: notice.response,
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
	await tellFallenAffection(player, Effect.TIRED, notice.response, previous);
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
	extraDamage?: ExtraDamage;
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
	await endAffectionIfDueUnderLock(player, {
		...notice, date
	});
	const cost = computeSetOffCost(player, date);
	if (!cost.canSetOff) {
		return {
			refusal: SET_OFF_REFUSALS.NOT_ENOUGH_HEALTH,
			cost
		};
	}
	const slowness = getSetOffSlowness(player, date);
	await endAlterationUnderLock(player, {
		...notice,
		date,
		slot: ALTERATION_SLOTS.ACTIVITY,
		cause: ALTERATION_END_CAUSES.SET_OFF,
		reason: NumberChangeReason.SET_OFF
	});

	/*
	 * Paid before the slowness arrives: the affection changing the cost is the one the cost was computed with. A price the
	 * player chose to pay, not a hit: it escapes the cap of a single loss, so that the cost shown is the cost paid
	 */
	const healthChange = await player.addHealth({
		amount: -cost.nominalHealthCost,
		response: notice.response,
		reason: NumberChangeReason.SET_OFF,
		inlineAffectionShare: true,
		uncappedLoss: true
	});
	const previous = snapshotAffection(player, date);
	const affection = await applyAffectionUnderLock(player, Effect.SLOW, {
		date,
		response: notice.response,
		reason: NumberChangeReason.SET_OFF,
		duration: slowness
	});
	await tellFallenAffection(player, Effect.SLOW, notice.response, previous);
	const extraDamage = extraDamageOf(healthChange);
	return {
		healthLost: -healthChange.applied,
		...extraDamage ? { extraDamage } : {},
		after: affectionAfterExit(player, affection)
	};
}

/**
 * The sleep a tired player catches up in a bed taken during the cooldown of the beds: half of the remaining tiredness,
 * the sleep they skipped. Null when the bed gives a normal night (no cooldown), for a player who is not tired, or when
 * there is nothing left to catch up
 * @param player
 * @param date
 * @returns the minutes of the sleep
 */
export function getCatchUpSleepMinutes(player: Player, date: Date): number | null {
	if (getNextBedAvailableAt(player.lastBedUsedAt, date) === null || player.getAffection(date) !== Effect.TIRED) {
		return null;
	}
	const minutes = Math.ceil(millisecondsToMinutes(asMilliseconds(player.affectionRemainingTime(date) * AlterationConstants.TIRED_CATCH_UP_SLEEP_RATIO)));
	return minutes > 0 ? minutes : null;
}

/**
 * A tired player takes a bed during its cooldown: the bed only lets them catch up the sleep they skipped. The
 * tiredness ends as they fall asleep, then they sleep half of its remaining time. The bed gives no health and cures
 * nothing else (the sleep gives its usual health at its end), and the cooldown is not restarted
 * @param player
 * @param bed - Where the end of the tiredness is told, and the reason logging the sleep
 * @returns the minutes slept, null when the player has no sleep to catch up there
 */
export async function catchUpSleepUnderLock(player: Locked<Player>, bed: {
	notice: AlterationNotice;
	reason: NumberChangeReason;
}): Promise<number | null> {
	const date = bed.notice.date ?? new Date();
	const minutes = getCatchUpSleepMinutes(player, date);
	if (minutes === null) {
		return null;
	}
	await cureAffectionUnderLock(player, ALTERATION_REMEDIES.BED, {
		...bed.notice,
		date
	});
	await TravelTime.applyEffect(player, Effect.SLEEPING, minutes, {
		date, reason: bed.reason
	});
	return minutes;
}
