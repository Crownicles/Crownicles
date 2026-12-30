import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { assertUnderLock } from "../../../../Lib/src/locks/CLSNamespace";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	AFFECTION_MINIMUM_DURATION_TRIGGERS,
	AffectionMinimumDurationTrigger,
	ALTERATION_END_CAUSES,
	ALTERATION_SLOTS,
	AlterationConstants,
	AlterationEndCause,
	AlterationRemedy,
	COOKED_REMEDIES,
	CookedRemedy
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerAffectionHealthLostPacket } from "../../../../Lib/src/packets/events/PlayerAffectionHealthLostPacket";
import { HealthAffectionShare } from "../../../../Lib/src/types/AlterationTypes";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { TravelTime } from "../maps/TravelTime";
import {
	assertPlayerHasNoPendingChanges, MissionsController, PLAYER_RESYNC_CALLERS
} from "../missions/MissionsController";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	asMilliseconds, asMinutes, Millisecond, millisecondsToHours, millisecondsToMinutes, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import {
	computeSpreadHealthLoss, SpreadHealthLossInput
} from "./AffectionHealth";
import {
	AffectionArrival, resolveAffectionArrival, TimedAffection
} from "./AffectionFusion";
import { logAfterCommit } from "../database/logs/logAfterCommit";
import {
	logAlterationEnd, snapshotAlteration
} from "./AlterationEndLogs";
import {
	pendingTriggerData, tellFallenAffection
} from "./AffectionSheet";
import { drawCaughtAffection } from "./CaughtCold";
import { TimeConstants } from "../../../../Lib/src/constants/TimeConstants";
import type { HealthPotionRelief } from "../../../../Lib/src/packets/commands/CommandDrinkPacket";

/**
 * Where and when the transitions of the alterations of a player are told
 */
export type AlterationNotice = {
	response: CrowniclesPacket[];

	// Whether the ends are told in this response: false when the response belongs to another player
	notify: boolean;
	date?: Date;
};

export type AlterationEndRequest = AlterationNotice & {
	slot: typeof ALTERATION_SLOTS.ACTIVITY | typeof ALTERATION_SLOTS.AFFECTION;
	cause: AlterationEndCause;

	// Affection slot only: the part of a fusion its partial cure leaves, with the remaining time of the fusion
	remainingAffection?: Effect;

	// The cooked remedy drunk, when the cause is a cooked remedy, for the logs
	cookedRemedy?: CookedRemedy;

	// Reason logging the time an activity ended early skips, not logged without one
	reason?: NumberChangeReason;
};

type EndedAlteration = {
	alteration: Effect;
	healthRecovered?: number;
	healthAffectionShare?: HealthAffectionShare;

	// Packets of the ends this one caused (the sleep curing an affection), told after it
	followingPackets: CrowniclesPacket[];
};

function isCookedRemedy(remedy: AlterationRemedy): remedy is CookedRemedy {
	return (Object.values(COOKED_REMEDIES) as AlterationRemedy[]).includes(remedy);
}

function endCauseOfRemedy(remedy: AlterationRemedy): AlterationEndCause {
	return isCookedRemedy(remedy) ? ALTERATION_END_CAUSES.COOKED_REMEDY : remedy;
}

/**
 * Health recovered by the time spent in the activity (the sleep), credited when it ends
 */
function activityHealth(player: Player, activity: Effect, date: Date): number {
	const duration = minutesToMilliseconds(asMinutes(player.effectDuration));
	const end = player.effectEndDate.valueOf();
	const spent = Math.min(Math.max(Math.min(date.valueOf(), end) - (end - duration), 0), duration);
	return Math.round(player.getMaxHealth() * activity.healthRatioPerHour * millisecondsToHours(asMilliseconds(spent)));
}

/**
 * Credit the health of the alteration that just ended
 */
async function creditEndHealthUnderLock(
	player: Locked<Player>,
	request: AlterationEndRequest,
	recovered: number,
	reason: NumberChangeReason
): Promise<Pick<EndedAlteration, "healthRecovered" | "healthAffectionShare">> {
	if (recovered <= 0) {
		return {};
	}

	const change = await player.addHealth({
		amount: recovered,
		response: request.response,
		inlineAffectionShare: true,
		reason
	});
	return {
		healthRecovered: change.applied,
		...change.share ? { healthAffectionShare: change.share } : {}
	};
}

/**
 * Empty the activity slot. A natural end only drops the activity, whose time is over; any other end first skips its
 * remaining time, like the tokens always did
 */
async function clearActivityUnderLock(player: Locked<Player>, request: AlterationEndRequest, date: Date): Promise<EndedAlteration | null> {
	const activity = Effect.getById(player.effectId);
	if (!activity?.isActivity()) {
		return null;
	}
	const isNatural = request.cause === ALTERATION_END_CAUSES.NATURAL;
	if (isNatural && !player.currentEffectFinished(date)) {
		return null;
	}
	const recovered = activityHealth(player, activity, date);
	if (isNatural) {
		await TravelTime.clearActivity(player);
	}
	else {
		// IGNORE: without a reason from the caller, the skipped time is not logged
		await TravelTime.removeEffect(player, request.reason ?? NumberChangeReason.IGNORE);
	}
	const health = await creditEndHealthUnderLock(player, request, recovered, NumberChangeReason.SLEEP);
	const followingPackets: CrowniclesPacket[] = [];
	if (isNatural && activity.naturalEndRemedy) {
		await cureAffectionUnderLock(player, activity.naturalEndRemedy, {
			...request,
			response: followingPackets,
			date
		});
	}
	return {
		alteration: activity,
		...health,
		followingPackets
	};
}

/**
 * Make the time a time travel skips pass for the affection of the player too, without saving it: an affection then
 * lasts the same stretch of the trip whatever the tokens, the time potions and the gains of time, so it touches a
 * predictable number of events
 * @param player
 * @param time - The time skipped, negative for a time the affection did not live (the player was down)
 */
export function advanceAffection(player: Player, time: Millisecond): void {
	if (!player.affectionStartDate || !player.affectionEndDate) {
		return;
	}
	player.affectionStartDate = new Date(player.affectionStartDate.valueOf() - time);
	player.affectionEndDate = new Date(player.affectionEndDate.valueOf() - time);

	// Moved along, so that a ration eaten before this affection stays before it (see hasEatenRationDuringAffection)
	if (player.rationEatenAt) {
		player.rationEatenAt = new Date(player.rationEatenAt.valueOf() - time);
	}
}

/**
 * Empty the affection slot of the player, without saving it nor telling it: only the exit point, the sleep taking the
 * place of the tiredness and the test commands resetting a player do it
 * @param player
 */
export function emptyAffectionSlot(player: Player): void {
	player.affectionId = Effect.NO_EFFECT.id;
	player.affectionStartDate = null;
	player.affectionEndDate = null;
	player.affectionEndPending = false;
	player.affectionLastsUntilTrigger = false;
	player.affectionHealthLost = 0;
	player.setAffectionInheritance([]);
}

/**
 * Leave the part of a fusion a partial cure did not cure: it keeps the remaining time of the fusion and starts losing
 * its own spread health loss from now on, without the share of the time already elapsed. The effects the fusion
 * inherited go away with the fusion
 */
async function keepAffectionPart(player: Player, part: Effect, date: Date): Promise<void> {
	player.affectionId = part.id;
	player.setAffectionInheritance([]);
	const spread = await getSpreadHealthLoss(player, date);
	player.affectionHealthLost = spread
		? computeSpreadHealthLoss({
			...spread.input,
			alreadyLost: 0
		}).totalLost
		: 0;
}

/**
 * Settle damage accrued before a cure or natural expiry, then clear the slot or keep the uncured part.
 */
async function clearAffectionUnderLock(player: Locked<Player>, request: AlterationEndRequest, date: Date): Promise<EndedAlteration | null> {
	const affection = Effect.getById(player.affectionId);
	if (!affection?.isAffection()) {
		return null;
	}
	if (request.cause === ALTERATION_END_CAUSES.NATURAL && !player.isAffectionDue(date)) {
		return null;
	}
	await applySpreadHealthLossUnderLock(player, request.response, date);
	if (request.remainingAffection) {
		await keepAffectionPart(player, request.remainingAffection, date);
	}
	else {
		emptyAffectionSlot(player);
	}
	await player.save();
	const recovered = request.cause === ALTERATION_END_CAUSES.NATURAL && !player.isDead()
		? Math.round(player.getMaxHealth() * (affection.effects.naturalEndHealthRatio ?? 0))
		: 0;
	return {
		alteration: affection,
		...await creditEndHealthUnderLock(player, request, recovered, NumberChangeReason.AFFECTION),
		followingPackets: []
	};
}

/**
 * Whether the end is told: only in the response of the player, for the alterations whose end is announced
 */
function isToldEnd(ended: EndedAlteration, request: AlterationEndRequest): boolean {
	if (!request.notify || request.cause === ALTERATION_END_CAUSES.REPLACED) {
		return false;
	}
	return ended.alteration.announcesEnd;
}

function isEndPacketOf(packet: CrowniclesPacket, player: Player, alterationId: string): boolean {
	if (!(packet instanceof PlayerAlterationEndedPacket)) {
		return false;
	}
	return packet.keycloakId === player.keycloakId && packet.alterationId === alterationId;
}

/**
 * Tell the end, at most once per response, then the ends it caused
 */
function pushEndPacket(player: Player, ended: EndedAlteration, request: AlterationEndRequest, end: {
	date: Date; caught: Effect | null;
}): void {
	const {
		date, caught
	} = end;
	const alterationId = ended.alteration.id;
	const alreadyTold = request.response.some(packet => isEndPacketOf(packet, player, alterationId));
	if (isToldEnd(ended, request) && !alreadyTold) {
		const remainingAffection = player.getAffection(date);
		request.response.push(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: player.keycloakId,
			alterationId,
			cause: request.cause,
			...remainingAffection ? { remainingAffectionId: remainingAffection.id } : {},
			...caught ? { caughtAffectionId: caught.id } : {},
			...ended.healthRecovered ? { healthRecovered: ended.healthRecovered } : {},
			...ended.healthAffectionShare ? { healthAffectionShare: ended.healthAffectionShare } : {}
		}));
	}
	request.response.push(...ended.followingPackets);
}

/**
 * Give the player what they caught at the end of an affection, told only in their own response
 */
async function catchAffectionUnderLock(player: Locked<Player>, caught: Effect, notice: AlterationNotice, date: Date): Promise<void> {
	await applyAffectionUnderLock(player, caught, {
		date, reason: NumberChangeReason.AFFECTION, response: notice.response
	});
	if (notice.notify) {
		await tellFallenAffection(player, caught, notice.response, null);
	}
}

/**
 * The single exit point of the alterations: every end of an activity or an affection goes through here. It empties the
 * slot, credits what the end gives (the health of the sleep), counts the recovery for the missions and tells the player.
 * The callers hold the player and missions locks ({@link withLockedPlayerAndMissions})
 * @returns whether an alteration ended: false when the slot is empty or, for a natural end, not due yet (a concurrent
 * cure or natural end already emptied it)
 */
export async function endAlterationUnderLock(player: Locked<Player>, request: AlterationEndRequest): Promise<boolean> {
	assertUnderLock("endAlterationUnderLock");
	const date = request.date ?? new Date();
	const snapshot = snapshotAlteration(player, request.slot);
	const ended = request.slot === ALTERATION_SLOTS.ACTIVITY
		? await clearActivityUnderLock(player, request, date)
		: await clearAffectionUnderLock(player, request, date);
	if (!ended) {
		return false;
	}
	logAlterationEnd(player, snapshot, {
		cause: request.cause,
		...request.cookedRemedy ? { cookedRemedy: request.cookedRemedy } : {},
		following: request.remainingAffection,
		date
	});
	if (request.cause !== ALTERATION_END_CAUSES.REPLACED && !ended.alteration.isBeneficial) {
		await MissionsController.update(player, request.response, { missionId: "recoverAlteration" });
	}
	const caught = request.cause === ALTERATION_END_CAUSES.NATURAL ? drawCaughtAffection(player, ended.alteration) : null;
	pushEndPacket(player, ended, request, {
		date, caught
	});
	if (caught) {
		await catchAffectionUnderLock(player, caught, request, date);
	}
	return true;
}

/**
 * Cure the affection of the player if the remedy cures it. A remedy curing one part of a fusion only leaves the other
 * part, with the remaining time of the fusion
 * @returns whether the affection was cured, wholly or partly
 */
export async function cureAffectionUnderLock(player: Locked<Player>, remedy: AlterationRemedy, notice: AlterationNotice): Promise<boolean> {
	const affection = Effect.getById(player.affectionId);
	if (!affection?.isCuredBy(remedy)) {
		return false;
	}
	const remainingAffection = affection.partialCureOf(remedy);
	return await endAlterationUnderLock(player, {
		...notice,
		slot: ALTERATION_SLOTS.AFFECTION,
		cause: endCauseOfRemedy(remedy),
		...isCookedRemedy(remedy) ? { cookedRemedy: remedy } : {},
		...remainingAffection ? { remainingAffection } : {}
	});
}

/**
 * When the affection in the slot of the player started and ends, in milliseconds
 */
type AffectionPeriod = {
	start: number;
	end: number;
};

/**
 * When the affection in the slot of the player started and ends. Null when a date is missing
 * @param player
 */
function getAffectionPeriod(player: Player): AffectionPeriod | null {
	const start = player.affectionStartDate?.valueOf();
	const end = player.affectionEndDate?.valueOf();
	return start === undefined || end === undefined
		? null
		: {
			start,
			end
		};
}

/**
 * The spread health loss of the affection in the slot of the player (lasting or due) at the given date, softened by
 * the weapon equipped now. Null when it has none
 */
async function getSpreadHealthLoss(player: Player, date: Date): Promise<{
	affection: Effect;
	input: SpreadHealthLossInput;
} | null> {
	const affection = Effect.getById(player.affectionId);
	const period = getAffectionPeriod(player);
	if (!affection || !period) {
		return null;
	}
	const weaponEnchantmentId = await player.getSofteningWeaponEnchantmentId("spreadHealthLossMultiplier");
	const ratio = affection.effectsSoftenedBy(affection.effectsWithInheritance(player.getAffectionInheritance()), weaponEnchantmentId).spreadHealthLossRatio;
	if (ratio === undefined) {
		return null;
	}
	const duration = period.end - period.start;
	return {
		affection,
		input: {
			totalLoss: Math.round(player.getMaxHealth() * ratio),
			alreadyLost: player.affectionHealthLost,
			elapsedRatio: duration > 0 ? (date.valueOf() - period.start) / duration : 1,
			health: player.getHealth()
		}
	};
}

/**
 * Apply the share of the spread health loss of the affection due at the given date. It never brings the player below
 * the minimum health
 */
export async function applySpreadHealthLossUnderLock(player: Locked<Player>, response: CrowniclesPacket[], date: Date): Promise<void> {
	const spread = await getSpreadHealthLoss(player, date);
	if (!spread) {
		return;
	}
	const {
		loss, totalLost
	} = computeSpreadHealthLoss(spread.input);
	if (totalLost === player.affectionHealthLost) {
		return;
	}
	player.affectionHealthLost = totalLost;
	await player.save();
	if (loss <= 0) {
		return;
	}
	await player.addHealth({
		amount: -loss,
		response,
		reason: NumberChangeReason.AFFECTION
	});
	response.push(makePacket(PlayerAffectionHealthLostPacket, {
		keycloakId: player.keycloakId,
		affectionId: spread.affection.id,
		healthLost: loss
	}));
}

function skippedDamage(spread: SpreadHealthLossInput, period: AffectionPeriod, saved: Millisecond, date: Date): number {
	// Offset only the extra damage due now. Rounding up each potion would erase a whole HP even for a minute.
	const elapsed = Math.max(0, date.valueOf() - period.start);
	const duration = period.end - period.start - saved;
	const before = computeSpreadHealthLoss(spread).totalLost;
	const after = computeSpreadHealthLoss({
		...spread, elapsedRatio: duration > 0 ? elapsed / duration : 1
	}).totalLost;
	return after - before;
}

/**
 * Only shorten the timer, never skip the event or move the trip. Base power counts even
 * at the healing cap, where an injured player cannot gain any more health.
 */
export async function easeAffectionUnderLock(player: Locked<Player>, power: number, notice: AlterationNotice): Promise<HealthPotionRelief | undefined> {
	assertUnderLock("easeAffectionUnderLock");
	const date = notice.date ?? new Date();
	const affection = player.getAffection(date);
	const period = getAffectionPeriod(player);
	if (!affection?.canBeEasedByHealthPotion() || !period) {
		return undefined;
	}
	const reduction = minutesToMilliseconds(asMinutes(power * AlterationConstants.HEALTH_POTION_MINUTES_PER_POWER));
	const saved = asMilliseconds(Math.min(reduction, player.affectionRemainingTime(date)));
	if (saved <= 0) {
		return undefined;
	}
	const spread = await getSpreadHealthLoss(player, date);
	if (spread) {
		player.affectionHealthLost += skippedDamage(spread.input, period, saved, date);
	}
	player.affectionEndDate = new Date(period.end - saved);
	await player.save();
	await endAffectionIfDueUnderLock(player, {
		...notice, date
	});
	const minutesSaved = asMinutes(Math.floor(saved / TimeConstants.MS_TIME.MINUTE));
	if (!player.affectionEndDate) {
		return {
			id: affection.id, minutesSaved, ended: true
		};
	}
	return {
		id: affection.id,
		endTime: player.affectionEndDate.valueOf(),
		minutesSaved,
		...pendingTriggerData(player, affection)
	};
}

/**
 * End the activity and the affection whose time is over, and apply the spread health loss due by now. Run at each report
 */
export async function endFinishedAlterationsUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<void> {
	const date = notice.date ?? new Date();
	await applySpreadHealthLossUnderLock(player, notice.response, date);
	if (Effect.getById(player.effectId)?.isActivity() && player.currentEffectFinished(date)) {
		await endAlterationUnderLock(player, {
			...notice,
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL,
			date
		});
	}
	await endAffectionIfDueUnderLock(player, {
		...notice,
		date
	});
}

/**
 * End the finished alterations of a player whose command reads them without going through /report: a sleep already over
 * must give its health and its cure first
 * @param player - The player, without pending changes
 * @param response
 */
export async function settleFinishedAlterations(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await runUnderAlterationsLock(player, lockedPlayer => endFinishedAlterationsUnderLock(lockedPlayer, {
		response,
		notify: true
	}));
}

export async function endAffectionIfDueUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<void> {
	if (!player.isAffectionDue(notice.date ?? new Date())) {
		return;
	}
	await endAlterationUnderLock(player, {
		...notice,
		slot: ALTERATION_SLOTS.AFFECTION,
		cause: ALTERATION_END_CAUSES.NATURAL
	});
}

/**
 * The trigger of the minimum duration of the affection happened: the affection now only lasts its duration, and ends
 * right away when that is over
 */
async function meetAffectionTriggerUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<void> {
	player.affectionLastsUntilTrigger = false;
	await player.save();
	await endAffectionIfDueUnderLock(player, notice);
}

/**
 * Whether the affection of the player still lasts until the given trigger
 */
function awaitsTrigger(player: Player, trigger: AffectionMinimumDurationTrigger): boolean {
	return player.affectionLastsUntilTrigger && Effect.getById(player.affectionId)?.minimumDurationTrigger === trigger;
}

/**
 * An event, mini or big, ended: the affections that started before it have been lived at least once
 * @param player
 * @param eventStartDate - When the event started: an affection given by the event itself waits for the next one
 * @param notice
 */
export async function onEventEndedUnderLock(player: Locked<Player>, eventStartDate: Date, notice: AlterationNotice): Promise<void> {
	if (!Effect.getById(player.affectionId)?.isAffection()) {
		return;
	}
	const startedBeforeTheEvent = (player.affectionStartDate?.valueOf() ?? Infinity) < eventStartDate.valueOf();
	if (startedBeforeTheEvent && awaitsTrigger(player, AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END)) {
		await meetAffectionTriggerUnderLock(player, notice);
		return;
	}
	await endAffectionIfDueUnderLock(player, notice);
}

/**
 * A destination was chosen: an affection drawing the destination at random has played
 */
export async function onDestinationChosenUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<void> {
	if (awaitsTrigger(player, AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE)) {
		await meetAffectionTriggerUnderLock(player, notice);
	}
}

/**
 * How an affection is applied
 */
export type AffectionApplication = {
	date: Date;
	reason: NumberChangeReason;
	response?: CrowniclesPacket[];

	// The duration of the affection when it is not its usual one (the tiredness of a forced wake)
	duration?: Millisecond;
};

/**
 * What the affection slot of the player holds once the given affection arrives
 */
function resolveArrival(player: Player, incoming: TimedAffection, date: Date, current = player.getAffection(date)): AffectionArrival {
	if (!current) {
		return {
			...incoming,
			keepsCurrent: false
		};
	}
	return resolveAffectionArrival({
		affection: current,
		duration: player.affectionRemainingTime(date),
		inheritedFrom: player.getAffectionInheritance()
	}, incoming);
}

/**
 * The affection of a player that an arriving affection only prolongs, and by how much
 */
export type AffectionProlongation = {
	affection: Effect;
	extension: Millisecond;
};

/**
 * What an affection arriving now would do to the affection of the player, to tell the cost of an exit before the player
 * chooses it: the current affection it would only prolong, and by how much. Null when it would take the slot
 * @param player
 * @param incoming - The arriving affection and its duration
 * @param date
 * @param current - The affection it meets, when the exit first changes the one of the player
 */
export function getAffectionProlongation(player: Player, incoming: Pick<TimedAffection, "affection" | "duration">, date: Date, current = player.getAffection(date)): AffectionProlongation | null {
	const arrival = resolveArrival(player, {
		...incoming,
		inheritedFrom: []
	}, date, current);
	return arrival.keepsCurrent
		? {
			affection: arrival.affection,
			extension: asMilliseconds(arrival.duration - player.affectionRemainingTime(date))
		}
		: null;
}

/**
 * Whether the arriving affection changes nothing: a full stomach on a harmful affection, a hunger on a full stomach
 */
function changesNothing(player: Player, arrival: AffectionArrival, date: Date): boolean {
	return arrival.keepsCurrent && arrival.duration === player.affectionRemainingTime(date);
}

/**
 * Put an affection in the affection slot. A player already having one goes through the resolution of the fusions. An
 * affection putting the character to sleep (dead drunk) starts the sleep
 * @param player
 * @param affection
 * @param context
 * @returns the affection the slot holds afterwards
 */
export async function applyAffectionUnderLock(player: Locked<Player>, affection: Effect, context: AffectionApplication): Promise<Effect> {
	const {
		date, response, reason
	} = context;

	// A direct action can replace an expired slot before /report settles its remaining damage and missions.
	await endAffectionIfDueUnderLock(player, {
		date, response: response ?? [], notify: response !== undefined
	});
	const incoming: TimedAffection = {
		affection,
		duration: context.duration ?? minutesToMilliseconds(asMinutes(affection.timeMinutes)),
		inheritedFrom: []
	};
	const arrival = resolveArrival(player, incoming, date);
	if (changesNothing(player, arrival, date)) {
		return arrival.affection;
	}

	// A fusion or a longer affection takes the place of the current one: it ends, replaced
	const replaced = !arrival.keepsCurrent && player.getAffection(date) ? snapshotAlteration(player, ALTERATION_SLOTS.AFFECTION) : null;
	if (!arrival.keepsCurrent) {
		player.affectionStartDate = date;
		player.affectionHealthLost = 0;
	}
	player.affectionId = arrival.affection.id;
	player.setAffectionInheritance(arrival.inheritedFrom);
	player.affectionEndDate = new Date(date.valueOf() + arrival.duration);
	player.affectionEndPending = true;
	player.affectionLastsUntilTrigger = true;
	await player.save();
	logAlterationEnd(player, replaced, {
		cause: ALTERATION_END_CAUSES.REPLACED,
		following: arrival.affection,
		date
	});
	logAfterCommit(logs => logs.logAlteration(player.keycloakId, affection.id, reason, millisecondsToMinutes(incoming.duration)));
	const sleep = arrival.keepsCurrent ? undefined : arrival.affection.fallsAsleep;
	if (sleep) {
		await TravelTime.applyEffect(player, Effect.SLEEPING, sleep.minutes, {
			date, reason
		});
	}
	return arrival.affection;
}

/**
 * A tired character falling asleep sleeps off their tiredness: the tiredness ends (replaced by the sleep, without
 * telling it), and the sleep lasts its remaining time plus the sleep asked, at least the minimum extra sleep. Getting
 * woken up again then costs a longer tiredness
 * @param player
 * @param sleepMinutes - The sleep asked
 * @param date
 * @returns the minutes the character sleeps
 */
export function sleepOffTiredness(player: Player, sleepMinutes: number, date: Date): number {
	if (player.getAffection(date) !== Effect.TIRED) {
		return sleepMinutes;
	}
	const tiredMinutes = Math.ceil(millisecondsToMinutes(player.affectionRemainingTime(date)));
	logAlterationEnd(player, snapshotAlteration(player, ALTERATION_SLOTS.AFFECTION), {
		cause: ALTERATION_END_CAUSES.REPLACED,
		following: Effect.SLEEPING,
		date
	});
	emptyAffectionSlot(player);
	return tiredMinutes + Math.max(sleepMinutes, AlterationConstants.TIRED_MINIMUM_EXTRA_SLEEP_MINUTES);
}

/**
 * Run a transition of the alterations of a player under the player and missions locks, then synchronize the given
 * instance with the committed row. For the callers that do not hold the locks yet
 * @param player - The player, without pending changes
 * @param transition - The transition, run on the locked player
 */
export async function runUnderAlterationsLock(player: Player, transition: (lockedPlayer: Locked<Player>) => Promise<void>): Promise<void> {
	assertPlayerHasNoPendingChanges(player, PLAYER_RESYNC_CALLERS.ALTERATIONS);
	const lockedPlayer = await withLockedPlayerAndMissions(player.id, async locked => {
		await transition(locked);
		return locked;
	});
	Object.assign(player, lockedPlayer);
}
