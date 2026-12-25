import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_END_CAUSES, ALTERATION_SLOTS, AlterationEndCause, CookedRemedy
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	asMilliseconds, asMinutes, millisecondsToMinutes, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import { LoggedAlterationEndCause } from "../database/logs/LogsAlterationEndLogger";
import { logAfterCommit } from "../database/logs/logAfterCommit";

type AlterationSlotOfPlayer = typeof ALTERATION_SLOTS.ACTIVITY | typeof ALTERATION_SLOTS.AFFECTION;

/**
 * The alteration in a slot of the player, with when it started and when its normal duration ends (epoch milliseconds),
 * read before the slot is emptied to log its end
 */
export type AlterationSnapshot = {
	alteration: Effect;
	slot: AlterationSlotOfPlayer;
	start: number;
	normalEnd: number;
};

/**
 * Why and when an alteration ended, and what the affection slot holds afterwards
 */
export type AlterationEnd = {
	cause: AlterationEndCause;

	// The cooked remedy drunk, when the cause is a cooked remedy
	cookedRemedy?: CookedRemedy;

	// The part a partial cure left, the affection that replaced it, or the sleep a tiredness ended in
	following?: Effect | null;

	date: Date;
};

function snapshotActivity(player: Player): AlterationSnapshot | null {
	const activity = Effect.getById(player.effectId);
	if (!activity?.isActivity()) {
		return null;
	}
	const normalEnd = player.effectEndDate.valueOf();
	return {
		alteration: activity,
		slot: ALTERATION_SLOTS.ACTIVITY,
		start: normalEnd - minutesToMilliseconds(asMinutes(player.effectDuration)),
		normalEnd
	};
}

/**
 * When the affection of the player started and when its normal duration ends, null when a date is missing
 */
function affectionPeriodOf(player: Player): Pick<AlterationSnapshot, "start" | "normalEnd"> | null {
	const start = player.affectionStartDate?.valueOf();
	const normalEnd = player.affectionEndDate?.valueOf();
	return start === undefined || normalEnd === undefined
		? null
		: {
			start,
			normalEnd
		};
}

function snapshotAffection(player: Player): AlterationSnapshot | null {
	const affection = Effect.getById(player.affectionId);
	const period = affectionPeriodOf(player);
	if (!affection?.isAffection() || !period) {
		return null;
	}
	return {
		alteration: affection,
		slot: ALTERATION_SLOTS.AFFECTION,
		...period
	};
}

/**
 * The alteration in a slot of the player and its period, null when the slot is empty
 * @param player
 * @param slot
 */
export function snapshotAlteration(player: Player, slot: AlterationSlotOfPlayer): AlterationSnapshot | null {
	return slot === ALTERATION_SLOTS.ACTIVITY ? snapshotActivity(player) : snapshotAffection(player);
}

/**
 * The cause of an end as logged: the cooked remedy drunk takes the place of « a cooked remedy ». Null for a cooked
 * remedy that is not given
 */
function loggedEndCause(end: AlterationEnd): LoggedAlterationEndCause | null {
	if (end.cause !== ALTERATION_END_CAUSES.COOKED_REMEDY) {
		return end.cause;
	}
	return end.cookedRemedy ?? null;
}

function toWholeMinutes(milliseconds: number): number {
	return Math.max(0, Math.round(millisecondsToMinutes(asMilliseconds(milliseconds))));
}

/**
 * Log the end of an alteration, to measure how the players get rid of their alterations: why it ended, how long it
 * lasted (an activity never longer than its duration, an affection until its trigger) and how much of its normal
 * duration the end saved
 * @param player
 * @param snapshot - The alteration as it was in its slot before it ended, null when the slot was empty
 * @param end
 */
export function logAlterationEnd(player: Player, snapshot: AlterationSnapshot | null, end: AlterationEnd): void {
	const cause = loggedEndCause(end);
	if (!snapshot || cause === null) {
		return;
	}
	const date = end.date.valueOf();
	const livedUntil = snapshot.slot === ALTERATION_SLOTS.ACTIVITY ? Math.min(date, snapshot.normalEnd) : date;
	const data = {
		alterationId: snapshot.alteration.id,
		cause,
		...end.following ? { followingAlterationId: end.following.id } : {},
		livedMinutes: toWholeMinutes(livedUntil - snapshot.start),
		savedMinutes: toWholeMinutes(snapshot.normalEnd - date)
	};
	logAfterCommit(logs => logs.logAlterationEnd(player.keycloakId, data));
}
