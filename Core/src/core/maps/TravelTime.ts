import Player from "../database/game/models/Player";
import {
	asMilliseconds, asMinutes, Millisecond, millisecondsToMinutes, minutesToMilliseconds, nowMs
} from "../../../../Lib/src/utils/TimeUtils";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { Maps } from "./Maps";
import { PVEConstants } from "../../../../Lib/src/constants/PVEConstants";
import { MapLinkDataController } from "../../data/MapLink";
import { logAfterCommit } from "../database/logs/logAfterCommit";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { ReportConstants } from "../../../../Lib/src/constants/ReportConstants";
import {
	advanceAffection, applyAffectionUnderLock, sleepOffTiredness
} from "../alterations/PlayerAlterations";

/**
 * What a time travel moves besides the trip
 */
type TimeTravelScope = {

	// The affection lives the time skipped. Not when only a pause of the trip ends: no event happens in a pause
	movesAffection: boolean;
};

type EffectApplication = {
	reason: NumberChangeReason;
	date?: Date;
	response?: CrowniclesPacket[];
};

/**
 * Travel time functions class
 */
export abstract class TravelTime {
	/*
	 * Understand travel time
	 *
	 * Variables :
	 * travelStart -> player.startTravelDate
	 * effectEnd -> player.effectEndDate
	 * effectDuration -> player.effectDuration
	 * effectStart -> travelStart + effectEnd - effectDuration
	 * tripDuration -> MapLink.tripDuration
	 * travelEnd -> travelStart + effectDuration + tripDuration
	 *
	 * This is a scheme of a travel trip :
	 *
	 *      [                               tripDuration                               ]
	 *                         [   effectDuration  ]
	 *
	 *      |------------------|###################|-----------------🧍‍----------------|
	 *      ^                  ^                   ^                 ^                 ^
	 *      |                  |                   |                 |                 |
	 * travelStart        effectStart          effectEnd            now            travelEnd
	 *
	 * Trivia :
	 * - In the /report interface, the effectStart to effectEnd period is hidden and if the player is in this, he is shown as stopped
	 * - Time travel moves all variables to the left (or right if going to the past), the affection included
	 * - Ending a pause (removeEffect) moves the travel variables only: no event happens in a pause, so the affection does not move
	 */

	/**
	 * Get the travel data
	 * @param player
	 * @param date
	 */
	static async getTravelData(player: Player, date: Date): Promise<{
		travelStartTime: Millisecond;
		travelEndTime: Millisecond;
		effectStartTime: Millisecond;
		effectEndTime: Millisecond;
		effectDuration: Millisecond;
		effectRemainingTime: Millisecond;
		playerTravelledTime: Millisecond;
		lastStopTime: Millisecond;
		nextSmallEventTime: Millisecond;
	}> {
		const data = this.getTravelDataSimplified(player, date);

		const lastSmallEvent = await PlayerSmallEvents.getLastOfPlayer(player.id);
		const timeBetweenSmallEvents = Maps.isOnPveIsland(player) ? PVEConstants.TIME_BETWEEN_SMALL_EVENTS : Constants.REPORT.TIME_BETWEEN_MINI_EVENTS;

		// The next small event in 9min45 after the last thing that happened between the last start of the travel, small event (if there's one since the start of the travel) and end of alteration
		const lastStopTime = asMilliseconds(Math.max(
			data.travelStartTime,
			lastSmallEvent ? lastSmallEvent.time : -1,
			data.effectEndTime
		));
		const nextSmallEventTime = asMilliseconds(lastStopTime + timeBetweenSmallEvents);

		return {
			travelStartTime: data.travelStartTime,
			travelEndTime: data.travelEndTime,
			effectStartTime: data.effectStartTime,
			effectEndTime: data.effectEndTime,
			effectDuration: data.effectDuration,
			effectRemainingTime: data.effectRemainingTime,
			playerTravelledTime: data.playerTravelledTime,
			lastStopTime,
			nextSmallEventTime
		};
	}

	/**
	 * Get the travel data without the small events' data. May be useful if it is not necessary or if the player doesn't
	 * have the small events data
	 * @param player
	 * @param date
	 */
	static getTravelDataSimplified(player: Player, date: Date): {
		travelStartTime: Millisecond;
		travelEndTime: Millisecond;
		effectStartTime: Millisecond;
		effectEndTime: Millisecond;
		effectDuration: Millisecond;
		effectRemainingTime: Millisecond;
		playerTravelledTime: Millisecond;
	} {
		// Basic variables
		const travelStartTime = player.startTravelDate.valueOf();
		let effectEndTime = player.effectEndDate.valueOf();
		let effectDuration = minutesToMilliseconds(asMinutes(player.effectDuration));

		// Check to avoid errors. If the effect is before the travel starts, move it to the beginning of the start travel
		if (effectEndTime < travelStartTime) {
			effectEndTime = travelStartTime;
		}

		/*
		 * Check to avoid errors. If the effect starts before the start of the travel, cut the duration to make it begin
		 * At the start of the travel
		 */
		if (effectEndTime - effectDuration < travelStartTime) {
			effectDuration = asMilliseconds(effectEndTime - travelStartTime);
		}

		// Basic variables
		const effectStartTime = effectEndTime - effectDuration;
		const tripDuration = minutesToMilliseconds(asMinutes(MapLinkDataController.instance.getById(player.mapLinkId)!.tripDuration));
		const travelEndTime = travelStartTime + effectDuration + tripDuration;
		let effectRemainingTime = effectEndTime - date.valueOf();
		if (effectRemainingTime < 0) {
			effectRemainingTime = 0;
		}

		// Player travelled time
		let playerTravelledTime = date.valueOf() - travelStartTime;
		if (date.valueOf() > effectEndTime) {
			playerTravelledTime -= effectDuration;
		}
		else if (date.valueOf() > effectStartTime) {
			playerTravelledTime -= date.valueOf() - effectStartTime;
		}

		return {
			travelStartTime: asMilliseconds(travelStartTime),
			travelEndTime: asMilliseconds(travelEndTime),
			effectStartTime: asMilliseconds(effectStartTime),
			effectEndTime: asMilliseconds(effectEndTime),
			effectDuration,
			effectRemainingTime: asMilliseconds(effectRemainingTime),
			playerTravelledTime: asMilliseconds(playerTravelledTime)
		};
	}

	/**
	 * Get how far a player has progressed through their current trip, clamped
	 * between the departure (0) and the destination (1).
	 */
	static getTravelProgress(player: Player, date = new Date()): number {
		const travelData = this.getTravelDataSimplified(player, date);
		const tripDuration = travelData.travelEndTime - travelData.travelStartTime - travelData.effectDuration;
		if (tripDuration <= 0) {
			return 1;
		}
		return Math.min(1, Math.max(0, travelData.playerTravelledTime / tripDuration));
	}

	/**
	 * Move the start of the current trip or city stay with the effect, so that the time travel is rewarded except the part spent under the effect
	 * @param player
	 * @param timeMs The time in milliseconds in the future (negative for the past)
	 */
	private static moveStayStart(player: Player, timeMs: Millisecond): void {
		// 0 is the sentinel value meaning "no travel in progress"
		if (Maps.isTravelling(player)) {
			player.startTravelDate = new Date(Math.max(player.startTravelDate.valueOf() - timeMs, 0));
		}
		else if (player.insideCity && player.cityArrivalDate) {
			player.cityArrivalDate = new Date(player.cityArrivalDate.valueOf() - timeMs);
		}
	}

	/**
	 * Move travel-related timers by a duration expressed in milliseconds.
	 *
	 * @param player The player
	 * @param timeMs The time in milliseconds in the future (negative for the past)
	 * @param loggedTime The time in minutes to log
	 * @param reason The reason of the time travel
	 */
	private static async applyTimeTravel(player: Player, timeMs: Millisecond, loggedTime: number, reason: NumberChangeReason): Promise<void> {
		let adjustedTimeMs = timeMs;
		const initialEffectEndDate = player.effectEndDate.valueOf();
		const currentTime = nowMs();

		// Move the end date of the effect
		player.effectEndDate = new Date(Math.max(player.effectEndDate.valueOf() - adjustedTimeMs, 0));
		TravelTime.moveStayStart(player, adjustedTimeMs);

		// If the effect is not active anymore and was active before
		if ((player.effectEndDate.valueOf() < currentTime) && (initialEffectEndDate > currentTime)) {
			// We only want to move the start travel date by the amount of the time travel
			adjustedTimeMs = asMilliseconds(currentTime - player.effectEndDate.valueOf());
		}

		if (currentTime > player.effectEndDate.valueOf()) {
			// Move the last small event
			const lastSmallEvent = await PlayerSmallEvents.getLastOfPlayer(player.id);
			if (lastSmallEvent) {
				lastSmallEvent.time -= adjustedTimeMs;
				await lastSmallEvent.save();
			}
		}

		logAfterCommit(logs => logs.logTimeWarp(player.keycloakId, loggedTime, reason));
	}

	/**
	 * Make a player execute a time travel
	 * Basically, all the variables are moved to the left (future positive time) or right (past, negative time)
	 * See the schema at the beginning of the file
	 *
	 * @param player The player
	 * @param time The time in minutes in the future (negative for the past)
	 * @param reason The reason of the time travel
	 */
	static async timeTravel(player: Player, time: number, reason: NumberChangeReason): Promise<void> {
		const timeMs = minutesToMilliseconds(asMinutes(time));
		await TravelTime.applyTimeTravel(player, timeMs, time, reason);
		advanceAffection(player, timeMs);
	}

	/**
	 * Make a player execute a time travel in milliseconds
	 * Basically, all the variables are moved to the left (future positive time) or right (past, negative time)
	 * See the schema at the beginning of the file
	 *
	 * @param player The player
	 * @param time The time in milliseconds in the future (negative for the past)
	 * @param reason The reason of the time travel
	 * @param scope What the time travel moves: the affection lives the time skipped, unless only a pause of the trip ends
	 */
	static async timeTravelMilliseconds(player: Player, time: Millisecond, reason: NumberChangeReason, scope: TimeTravelScope = { movesAffection: true }): Promise<void> {
		await TravelTime.applyTimeTravel(player, time, millisecondsToMinutes(time), reason);
		if (scope.movesAffection) {
			advanceAffection(player, time);
		}
	}

	/**
	 * Time of the current city stay spent under the effect of the player: like the effect period of a trip, it does not count as time spent in the city
	 * @param player
	 * @param date
	 */
	static getCityStayTimeUnderEffect(player: Player, date: Date): Millisecond {
		const cityArrivalDate = player.insideCity ? player.cityArrivalDate : null;
		if (!cityArrivalDate || !player.effectEndDate) {
			return asMilliseconds(0);
		}
		const effectEndTime = player.effectEndDate.valueOf();
		const effectStartTime = effectEndTime - minutesToMilliseconds(asMinutes(player.effectDuration));
		const overlapStart = Math.max(effectStartTime, cityArrivalDate.valueOf());
		const overlapEnd = Math.min(effectEndTime, date.valueOf());
		return asMilliseconds(Math.max(overlapEnd - overlapStart, 0));
	}

	/**
	 * Like a trip, a city stay does not earn the time spent under an effect being removed
	 * @param player
	 */
	private static excludeCityStayTimeUnderEffect(player: Player): void {
		const timeUnderEffect = TravelTime.getCityStayTimeUnderEffect(player, new Date());
		if (player.cityArrivalDate && timeUnderEffect > 0) {
			player.cityArrivalDate = new Date(player.cityArrivalDate.valueOf() + timeUnderEffect);
		}
	}

	/**
	 * Removes the activity of a player: the player time travels to its end, then the activity slot is emptied.
	 * Only the activity is touched: an affection does not pause the travel, and the pause skipped makes no time pass on
	 * the trip, so the affection does not move
	 * @param player
	 * @param reason
	 */
	static async removeEffect(player: Player, reason: NumberChangeReason): Promise<void> {
		// Make the player time travel to the end of the effect
		await TravelTime.timeTravelMilliseconds(player, player.effectRemainingTime(), reason, { movesAffection: false });
		await TravelTime.clearActivity(player);
	}

	/**
	 * Empty the activity slot of a player whose activity is over: the travel and the city stay no longer count the
	 * time it paused them, so the player stays where they are
	 * @param player
	 */
	static async clearActivity(player: Player): Promise<void> {
		// Move the start of the travel because the effect will have a duration of 0
		if (Maps.isTravelling(player)) {
			// Only the part of the effect overlapping the travel delayed it (#4633, #4859)
			const { effectDuration } = TravelTime.getTravelDataSimplified(player, new Date());
			player.startTravelDate = new Date(player.startTravelDate.valueOf() + effectDuration);
		}
		TravelTime.excludeCityStayTimeUnderEffect(player);

		/*
		 * Now we can safely remove the effect, as the player is after the effect. Its end date stays when it is in the
		 * past: the next small event is still counted from it
		 */
		player.effectId = Effect.NO_EFFECT.id;
		player.activityEndPending = false;
		player.effectDuration = 0;
		player.effectEndDate = new Date(Math.min(player.effectEndDate.valueOf(), Date.now()));

		// Save
		await player.save();
	}

	/**
	 * Check if effect uses custom duration
	 * @param effect
	 * @param time
	 */
	private static shouldUseCustomDuration(effect: Effect, time: number): boolean {
		return effect === Effect.OCCUPIED || (effect === Effect.SLEEPING && time > 0);
	}

	/**
	 * Duration in minutes of an effect applied with the given time
	 * @param effect
	 * @param time The time given with the effect, only used by the effects with a custom duration
	 */
	static getEffectDuration(effect: Effect, time: number): number {
		return this.shouldUseCustomDuration(effect, time) ? time : effect.timeMinutes;
	}

	/**
	 * Apply an effect to a player: an activity or a state replaces the activity, an affection goes to the affection slot
	 * @param player
	 * @param effect
	 * @param time
	 * @param context The source, start time and response for any affection ending at this transition
	 */
	static async applyEffect(player: Player, effect: Effect, time: number, context: EffectApplication): Promise<void> {
		const {
			date = new Date(), reason, response
		} = context;
		if (effect.isAffection()) {
			await applyAffectionUnderLock(player, effect, {
				date, reason, response
			});
			return;
		}

		/*
		 * Reason is IGNORE here because you don't want to log a time warp when you get an alteration
		 * First remove the effect (if the effect is time related)
		 */
		if (![
			Effect.NO_EFFECT.id,
			Effect.NOT_STARTED.id,
			Effect.DEAD.id
		].includes(player.effectId)) {
			await this.removeEffect(player, NumberChangeReason.IGNORE);
		}

		// Apply the new effect
		player.effectId = effect.id;
		player.activityEndPending = effect.isActivity();

		// OCCUPIED always uses custom duration, SLEEPING only if time > 0 is provided
		player.effectDuration = this.getEffectDuration(effect, time);
		if (effect === Effect.SLEEPING) {
			player.effectDuration = sleepOffTiredness(player, player.effectDuration, date);
		}
		player.effectEndDate = new Date(date.valueOf() + minutesToMilliseconds(asMinutes(player.effectDuration)));

		// A death starts a rest the player is told about once it gave back the whole health
		if (effect === Effect.DEAD) {
			player.convalescenceNotified = false;
		}

		// Save and log
		await player.save();
		logAfterCommit(logs => logs.logAlteration(player.keycloakId, effect.id, reason, time));
	}

	/**
	 * Calculates a score based on the time traveled
	 * @param time - time must be in milliseconds
	 */
	static timeTravelledToScore(time: Millisecond): number {
		const timeMinutes = millisecondsToMinutes(time);
		const score = timeMinutes + RandomUtils.crowniclesRandom.integer(0, timeMinutes / Constants.REPORT.BONUS_POINT_TIME_DIVIDER);
		return score > 0 ? score : 0; // Return 0 if the score is negative
	}

	/**
	 * What the trip a player leaves for the boat is rewarded on: its time, and the small events met on the way
	 * @param player
	 */
	private static async joinBoatEarnings(player: Player): Promise<{
		rewardedTime: Millisecond; scoreFromSmallEvent: number;
	}> {
		const travelData = TravelTime.getTravelDataSimplified(player, new Date());
		const timeTravelled = travelData.playerTravelledTime;

		// Calculate score from small event
		let scoreFromSmallEvent = 0;

		// Divide by 3 if the player has travelled between 30 minutes and 1 hour.
		if (timeTravelled >= Constants.JOIN_BOAT.TIME_TRAVELLED_THIRTY_MINUTES && timeTravelled < Constants.JOIN_BOAT.TIME_TRAVELLED_ONE_HOUR) {
			scoreFromSmallEvent = Math.floor(await PlayerSmallEvents.calculateCurrentScore(player) / Constants.JOIN_BOAT.DIVISOR_TIME_TRAVELLED_LESS_THAN_ONE_HOUR);
		}
		if (timeTravelled >= Constants.JOIN_BOAT.TIME_TRAVELLED_ONE_HOUR) {
			scoreFromSmallEvent = await PlayerSmallEvents.calculateCurrentScore(player);
		}
		let adjustedTravelTime = asMilliseconds(Math.max(timeTravelled - Constants.JOIN_BOAT.TIME_TRAVELLED_SUBTRAHEND, 0));
		const maxTravelTime = minutesToMilliseconds(ReportConstants.TIME_LIMIT);
		if (adjustedTravelTime > maxTravelTime) {
			adjustedTravelTime = maxTravelTime;
		}
		return {
			rewardedTime: adjustedTravelTime, scoreFromSmallEvent
		};
	}

	/**
	 * Calculates a score based on the time traveled and the small events done during the trip.
	 * Used when a player boards a boat (joinBoat command or goToPVEIsland small event).
	 */
	static async joinBoatScore(player: Player): Promise<number> {
		const {
			rewardedTime, scoreFromSmallEvent
		} = await TravelTime.joinBoatEarnings(player);
		return TravelTime.timeTravelledToScore(rewardedTime) + scoreFromSmallEvent;
	}

	/**
	 * The least `joinBoatScore` can give now, its bonus being drawn at random: it only grows while the player hesitates
	 * @param player
	 */
	static async guaranteedJoinBoatScore(player: Player): Promise<number> {
		const {
			rewardedTime, scoreFromSmallEvent
		} = await TravelTime.joinBoatEarnings(player);
		return Math.floor(millisecondsToMinutes(rewardedTime)) + scoreFromSmallEvent;
	}
}
