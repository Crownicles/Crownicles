import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { assertUnderLock } from "../../../../Lib/src/locks/CLSNamespace";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	AFFECTION_MINIMUM_DURATION_TRIGGERS,
	AffectionMinimumDurationTrigger,
	ALTERATION_END_CAUSES,
	ALTERATION_SLOTS,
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
import { PlayerHealthAffectedPacket } from "../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { HealthAffectionShare } from "../../../../Lib/src/types/AlterationTypes";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { TravelTime } from "../maps/TravelTime";
import {
	assertPlayerHasNoPendingChanges, MissionsController, PLAYER_RESYNC_CALLERS
} from "../missions/MissionsController";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	asMilliseconds, asMinutes, millisecondsToHours, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import { computeSpreadHealthLoss } from "./AffectionHealth";
import {
	resolveSecondAffection, SecondAffectionResolution
} from "./SecondAffection";
import { crowniclesInstance } from "../../app";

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
 * Credit the health of the activity that just ended
 */
async function creditActivityHealthUnderLock(
	player: Locked<Player>,
	request: AlterationEndRequest,
	recovered: number
): Promise<Pick<EndedAlteration, "healthRecovered" | "healthAffectionShare">> {
	if (recovered <= 0) {
		return {};
	}

	// The share of the affection is told by the end of the activity, with the health recovered
	const healthResponse: CrowniclesPacket[] = [];
	const change = await player.addHealth({
		amount: recovered,
		response: healthResponse,
		reason: NumberChangeReason.SLEEP
	});
	request.response.push(...healthResponse.filter(packet => !(packet instanceof PlayerHealthAffectedPacket)));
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
	const health = await creditActivityHealthUnderLock(player, request, recovered);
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
 * Empty the affection slot of the player, without saving it nor telling it: only the exit point and the test commands
 * resetting a player do it
 * @param player
 */
export function emptyAffectionSlot(player: Player): void {
	player.affectionId = Effect.NO_EFFECT.id;
	player.affectionStartDate = null;
	player.affectionEndDate = null;
	player.affectionLastsUntilTrigger = false;
	player.affectionHealthLost = 0;
}

/**
 * Empty the affection slot. A natural end only happens once the affection is due, and first applies the rest of its
 * spread health loss
 */
async function clearAffectionUnderLock(player: Locked<Player>, request: AlterationEndRequest, date: Date): Promise<EndedAlteration | null> {
	const affection = Effect.getById(player.affectionId);
	if (!affection?.isAffection()) {
		return null;
	}
	if (request.cause === ALTERATION_END_CAUSES.NATURAL) {
		if (!player.isAffectionDue(date)) {
			return null;
		}
		await applySpreadHealthLossUnderLock(player, request.response, date);
	}
	emptyAffectionSlot(player);
	await player.save();
	return {
		alteration: affection,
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
function pushEndPacket(player: Player, ended: EndedAlteration, request: AlterationEndRequest, date: Date): void {
	const alterationId = ended.alteration.id;
	const alreadyTold = request.response.some(packet => isEndPacketOf(packet, player, alterationId));
	if (isToldEnd(ended, request) && !alreadyTold) {
		const remainingAffection = player.getAffection(date);
		request.response.push(makePacket(PlayerAlterationEndedPacket, {
			keycloakId: player.keycloakId,
			alterationId,
			cause: request.cause,
			...remainingAffection ? { remainingAffectionId: remainingAffection.id } : {},
			...ended.healthRecovered ? { healthRecovered: ended.healthRecovered } : {},
			...ended.healthAffectionShare ? { healthAffectionShare: ended.healthAffectionShare } : {}
		}));
	}
	request.response.push(...ended.followingPackets);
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
	const ended = request.slot === ALTERATION_SLOTS.ACTIVITY
		? await clearActivityUnderLock(player, request, date)
		: await clearAffectionUnderLock(player, request, date);
	if (!ended) {
		return false;
	}
	if (request.cause !== ALTERATION_END_CAUSES.REPLACED) {
		await MissionsController.update(player, request.response, { missionId: "recoverAlteration" });
	}
	pushEndPacket(player, ended, request, date);
	return true;
}

/**
 * Cure the affection of the player if the remedy cures it
 * @returns whether the affection was cured
 */
export async function cureAffectionUnderLock(player: Locked<Player>, remedy: AlterationRemedy, notice: AlterationNotice): Promise<boolean> {
	const affection = Effect.getById(player.affectionId);
	if (!affection?.isCuredBy(remedy)) {
		return false;
	}
	return await endAlterationUnderLock(player, {
		...notice,
		slot: ALTERATION_SLOTS.AFFECTION,
		cause: endCauseOfRemedy(remedy)
	});
}

/**
 * The spread health loss of the affection of the player over its duration, null when it has none
 */
function getSpreadHealthLoss(player: Player): {
	affection: Effect;
	ratio: number;
	start: number;
	end: number;
} | null {
	const affection = Effect.getById(player.affectionId);
	const ratio = affection?.effects.spreadHealthLossRatio;
	if (!affection || ratio === undefined) {
		return null;
	}
	const start = player.affectionStartDate?.valueOf();
	const end = player.affectionEndDate?.valueOf();
	return start === undefined || end === undefined
		? null
		: {
			affection, ratio, start, end
		};
}

/**
 * Apply the share of the spread health loss of the affection due at the given date. It never brings the player below
 * the minimum health
 */
export async function applySpreadHealthLossUnderLock(player: Locked<Player>, response: CrowniclesPacket[], date: Date): Promise<void> {
	const spread = getSpreadHealthLoss(player);
	if (!spread) {
		return;
	}
	const duration = spread.end - spread.start;
	const {
		loss, totalLost
	} = computeSpreadHealthLoss({
		totalLoss: Math.round(player.getMaxHealth() * spread.ratio),
		alreadyLost: player.affectionHealthLost,
		elapsedRatio: duration > 0 ? (date.valueOf() - spread.start) / duration : 1,
		health: player.getHealth()
	});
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

async function endAffectionIfDueUnderLock(player: Locked<Player>, notice: AlterationNotice): Promise<void> {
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
 * Put an affection in the affection slot. A player already having one goes through the resolution of a second affection
 * @param player
 * @param affection
 * @param context
 */
export async function applyAffectionUnderLock(player: Locked<Player>, affection: Effect, context: {
	date: Date;
	reason: NumberChangeReason;
}): Promise<void> {
	const { date } = context;
	const incoming = {
		affection,
		duration: minutesToMilliseconds(asMinutes(affection.timeMinutes))
	};
	const current = player.getAffection(date);
	const resolution: SecondAffectionResolution = current
		? resolveSecondAffection({
			affection: current,
			duration: player.affectionRemainingTime(date)
		}, incoming)
		: {
			...incoming,
			keepsCurrent: false
		};
	if (!resolution.keepsCurrent) {
		player.affectionStartDate = date;
		player.affectionHealthLost = 0;
	}
	player.affectionId = resolution.affection.id;
	player.affectionEndDate = new Date(date.valueOf() + resolution.duration);
	player.affectionLastsUntilTrigger = true;
	await player.save();
	crowniclesInstance?.logsDatabase.logAlteration(player.keycloakId, affection.id, context.reason, affection.timeMinutes)
		.then();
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
