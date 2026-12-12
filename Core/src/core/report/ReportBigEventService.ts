import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBigEventResultRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	Player, Players
} from "../database/game/models/Player";
import { MissionsController } from "../missions/MissionsController";
import { MapLinkDataController } from "../../data/MapLink";
import {
	BigEvent, BigEventDataController
} from "../../data/BigEvent";
import { PossibilityEntry } from "../../data/events/Possibility";
import {
	applyPossibilityOutcome,
	getIntroVariantAfterOutcome,
	getValidOutcomesForPlayer,
	PossibilityOutcomeEntry
} from "../../data/events/PossibilityOutcome";
import { verifyPossibilityOutcomeCondition } from "../../data/events/PossibilityOutcomeCondition";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import {
	ReactionCollectorBigEvent,
	ReactionCollectorBigEventPossibilityReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorBigEvent";
import { PacketUtils } from "../utils/PacketUtils";
import { TravelTime } from "../maps/TravelTime";
import { Maps } from "../maps/Maps";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { ReportConstants } from "../../../../Lib/src/constants/ReportConstants";
import { crowniclesInstance } from "../../app";
import {
	millisecondsToMinutes
} from "../../../../Lib/src/utils/TimeUtils";
import { chooseDestination } from "./ReportDestinationService";
import {
	PendingBigEventFight, startBigEventFight
} from "./ReportBigEventFightService";
import {
	Locked, LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../database/game/models/PlayerMissionsInfo";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import PetEntity from "../database/game/models/PetEntity";
import { getAvailablePetEntity } from "../../data/events/OutcomeRequirements";
import { EventTraces } from "../../data/events/EventTraces";
import { buildPendingTimeGainKey } from "../../data/events/OutcomeTimeGain";
import { notifyQuestStepOfBigEvent } from "../quests/Quests";
import { rememberWornEquipmentBillUnderLock } from "../death/RepairBill";

/**
 * Check all missions to check when you execute a big event
 * @param player
 * @param response
 */
export async function completeMissionsBigEvent(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await MissionsController.update(player, response, {
		missionId: "travelHours",
		params: {
			travelTime: player.getCurrentTripDuration()
		}
	});
	const endMapId = MapLinkDataController.instance.getById(player.mapLinkId)!.endMap;
	await MissionsController.update(player, response, {
		missionId: "goToPlace",
		params: { mapId: endMapId }
	});
	await MissionsController.update(player, response, {
		missionId: "exploreDifferentPlaces",
		params: { placeId: endMapId }
	});
	await MissionsController.update(player, response, {
		missionId: "fromPlaceToPlace",
		params: { mapId: endMapId }
	});
}

/**
 * Whether the given (event, possibility) pair corresponds to the
 * "end" choice on the very first big event (the tutorial entry point).
 */
function isFirstReportEndChoice(event: BigEvent, possibility: PossibilityEntry): boolean {
	return event.id === ReportConstants.FIRST_BIG_EVENT_ID && possibility[0] === ReportConstants.END_POSSIBILITY_ID;
}

/**
 * Special-case the "end" choice on the very first report (event id 0):
 * we want to log + acknowledge it but skip the full outcome pipeline.
 */
function handleFirstReportEnd(event: BigEvent, possibility: PossibilityEntry, freshPlayer: Player, response: CrowniclesPacket[]): void {
	crowniclesInstance?.logsDatabase.logBigEvent(freshPlayer.keycloakId, event.id, possibility[0], { id: "0" })
		.then();
	response.push(makePacket(CommandReportBigEventResultRes, {
		...ReportConstants.EMPTY_BIG_EVENT_RESULT,
		eventId: event.id,
		possibilityId: possibility[0]
	}));
}

/**
 * The outcomes of the possibility the player can get: their requirements and condition pass. Pure read of game data — safe outside the lock.
 * @param possibility
 * @param player
 * @param traces - The traces the player carries, as read by this occurrence of the event
 */
async function getPickableOutcomes(possibility: PossibilityEntry, player: Player, traces: EventTraces): Promise<PossibilityOutcomeEntry[]> {
	const validOutcomes: PossibilityOutcomeEntry[] = [];
	for (const [key, outcome] of await getValidOutcomesForPlayer(possibility[1].outcomes, player, traces)) {
		if (!outcome.condition || await verifyPossibilityOutcomeCondition(outcome.condition, player)) {
			validOutcomes.push([key, outcome]);
		}
	}
	return validOutcomes;
}

/**
 * A possibility the player plays, with the outcomes they can get
 */
type PlayedPossibility = {
	possibility: PossibilityEntry;
	outcomes: PossibilityOutcomeEntry[];
};

/**
 * The possibility the player plays and the outcomes they can get. The offer was read when the event was shown: when
 * every outcome of the chosen possibility went out of reach while the player was choosing (a guildmate's daily credits
 * money above the requirement of the only outcome a player in debt could still get), the player plays the end
 * possibility, as without an answer. Every event has an end outcome without any condition
 * @param event
 * @param chosen - The possibility the player chose
 * @param freshPlayer
 * @param traces - The traces the player carries, as read by this occurrence of the event
 */
async function resolvePlayedPossibility(event: BigEvent, chosen: PossibilityEntry, freshPlayer: Player, traces: EventTraces): Promise<PlayedPossibility> {
	const outcomes = await getPickableOutcomes(chosen, freshPlayer, traces);
	if (outcomes.length > 0 || chosen[0] === ReportConstants.END_POSSIBILITY_ID) {
		return {
			possibility: chosen,
			outcomes
		};
	}
	CrowniclesLogger.warn(`doPossibility: the possibility ${chosen[0]} of the big event ${event.id} has no outcome left for the player ${freshPlayer.id} — the end possibility is played instead`);
	const end = (await event.getPossibilities(freshPlayer)).find(possibility => possibility[0] === ReportConstants.END_POSSIBILITY_ID);
	return {
		possibility: end ?? chosen,
		outcomes: end ? await getPickableOutcomes(end, freshPlayer, traces) : []
	};
}

/**
 * Pick a random outcome of the possibility the player plays
 * @param played
 * @param freshPlayer
 */
function pickRandomOutcome(played: PlayedPossibility, freshPlayer: Player): PossibilityOutcomeEntry {
	if (played.outcomes.length === 0) {
		throw new Error(`The possibility ${played.possibility[0]} has no outcome for the player ${freshPlayer.id}`);
	}
	return RandomUtils.crowniclesRandom.pick(played.outcomes);
}

/**
 * The possibilities of the event offered to the player: those with at least one outcome they can get. A player whose
 * money is frozen by a debt cannot get the paid outcomes, which can leave a possibility without any
 * @param event
 * @param player
 */
async function getOfferedPossibilities(event: BigEvent, player: Player): Promise<PossibilityEntry[]> {
	const traces = await event.getTraces(player);
	const offered: PossibilityEntry[] = [];
	for (const possibility of await event.getPossibilities(player)) {
		if ((await getPickableOutcomes(possibility, player, traces)).length > 0) {
			offered.push(possibility);
		}
	}
	return offered;
}

/**
 * Update all the mission ids the outcome / possibility / event are tagged with.
 */
async function updateTagMissions(
	lockedPlayer: Player,
	response: CrowniclesPacket[],
	event: BigEvent,
	possibility: PossibilityEntry,
	randomOutcome: PossibilityOutcomeEntry
): Promise<void> {
	const tagsToVerify = (randomOutcome[1].tags ?? [])
		.concat(possibility[1].tags ?? [])
		.concat(event.tags ?? []);
	for (const tag of tagsToVerify) {
		await MissionsController.update(lockedPlayer, response, {
			missionId: tag,
			params: { tags: tagsToVerify }
		});
	}
}

/**
 * Keep the time gain of the outcome for the trip it just started: the first report of that trip tells it (outcomeTimeGain
 * small event). A trip that did not start (destination menu, death) never gets it
 * @param lockedPlayer
 * @param outcomeContext
 */
function keepTimeGainForTheTripUnderLock(
	lockedPlayer: Locked<Player>,
	outcomeContext: {
		event: BigEvent;
		possibility: PossibilityEntry;
		randomOutcome: PossibilityOutcomeEntry;
	}
): void {
	const {
		event, possibility, randomOutcome
	} = outcomeContext;
	if (!randomOutcome[1].timeGain || !Maps.isTravelling(lockedPlayer) || Maps.isArrived(lockedPlayer, new Date())) {
		return;
	}
	lockedPlayer.pendingTimeGain = buildPendingTimeGainKey({
		eventId: event.id,
		possibilityId: possibility[0],
		outcomeId: randomOutcome[0]
	});
}

/**
 * Body of the critical section: apply the outcome, persist the player,
 * log only after the row is durably saved. Runs under
 * `withLockedEntities([Player, PlayerMissionsInfo])`, plus the pet when the outcome changes its love points.
 * @returns the fight the outcome triggers, if the player survived it: the destination is then chosen after the fight
 */
async function applyLockedOutcomeUnderLock(
	lockedPlayer: Locked<Player>,
	outcomeContext: {
		event: BigEvent;
		possibility: PossibilityEntry;
		randomOutcome: PossibilityOutcomeEntry;
		time: number;
		pet: Locked<PetEntity> | null;
		nextIntroVariant: string | undefined;
	},
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<PendingBigEventFight | null> {
	const {
		event, possibility, randomOutcome, time, pet, nextIntroVariant
	} = outcomeContext;
	lockedPlayer.nextEvent = null;
	await rememberWornEquipmentBillUnderLock(lockedPlayer);
	await lockedPlayer.save();

	const {
		newMapLink, scoreAfterFight
	} = await applyPossibilityOutcome({
		eventId: event.id,
		possibilityName: possibility[0],
		outcome: randomOutcome,
		time,
		pet
	}, lockedPlayer, context, response);
	await notifyQuestStepOfBigEvent(response, lockedPlayer, event.id);

	const isDead = await lockedPlayer.killIfNeeded(response, NumberChangeReason.BIG_EVENT);

	const destination = {
		newMapLink,
		allowStayInCity: randomOutcome[1].forceLeaveCity !== true,
		forceStayInCity: randomOutcome[1].forceStayInCity ?? false
	};
	const pendingFight: PendingBigEventFight | null = randomOutcome[1].fight && !isDead
		? {
			eventId: event.id,
			possibilityId: possibility[0],
			outcomeId: randomOutcome[0],
			fight: randomOutcome[1].fight,
			destination,
			score: scoreAfterFight
		}
		: null;

	/*
	 * If the player is dead but a forced map link is provided, teleport them there.
	 * Otherwise, only choose destination if player is alive.
	 */
	if (!pendingFight && (newMapLink || !isDead)) {
		await chooseDestination(context, lockedPlayer, newMapLink, response, {
			mainPacket: false,
			allowStayInCity: destination.allowStayInCity,
			forceStayInCity: destination.forceStayInCity
		});
	}
	if (!isDead) {
		keepTimeGainForTheTripUnderLock(lockedPlayer, outcomeContext);
	}

	await MissionsController.update(lockedPlayer, response, { missionId: "doReports" });
	await updateTagMissions(lockedPlayer, response, event, possibility, randomOutcome);

	await lockedPlayer.save();

	// Log only after the outcome is durably persisted (#3760).
	crowniclesInstance?.logsDatabase.logBigEvent(lockedPlayer.keycloakId, event.id, possibility[0], {
		id: randomOutcome[0],
		introVariant: nextIntroVariant
	})
		.then();

	return pendingFight;
}

/**
 * Fallback when the locked row vanished between read and lock: drop the
 * outcome but keep the Discord UI responsive by pushing the next
 * destination packet (#3760).
 */
async function handleLockLost(freshPlayer: Player, context: PacketContext, response: CrowniclesPacket[]): Promise<void> {
	CrowniclesLogger.warn(
		`doPossibility: locked row vanished for player ${freshPlayer.id} — skipping possibility outcome and advancing player to next destination`
	);
	try {
		const fallbackPlayer = await Players.getById(freshPlayer.id);
		await chooseDestination(context, fallbackPlayer, null, response, { mainPacket: false });
	}
	catch (fallbackError) {
		CrowniclesLogger.warn(
			`doPossibility: fallback chooseDestination failed for player ${freshPlayer.id}: ${(fallbackError as Error).message}`
		);
	}
}

/**
 * @param event
 * @param chosenPossibility - The possibility the player chose, the end one without an answer
 * @param player
 * @param time
 * @param context
 * @param response
 */
async function doPossibility(
	event: BigEvent,
	chosenPossibility: PossibilityEntry,
	player: Player,
	time: number,
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<void> {
	const freshPlayer = await Players.getOrRegister(player.keycloakId);

	if (isFirstReportEndChoice(event, chosenPossibility)) {
		handleFirstReportEnd(event, chosenPossibility, freshPlayer, response);
		BlockingUtils.unblockPlayer(freshPlayer.keycloakId, BlockingConstants.REASONS.REPORT);
		return;
	}

	// This occurrence is only logged after its outcome: the trace of the event read here is the one its intro showed
	const traces = await event.getTraces(freshPlayer);
	const played = await resolvePlayedPossibility(event, chosenPossibility, freshPlayer, traces);
	const possibility = played.possibility;
	const randomOutcome = pickRandomOutcome(played, freshPlayer);

	/*
	 * Ensure the PlayerMissionsInfo row exists before we acquire the lock —
	 * `applyPossibilityOutcome` (via `applyOutcomeGems`) and the nested
	 * `MissionsController.update` calls both rely on this row, and a missing
	 * row would otherwise force an INSERT inside the locked transaction.
	 */
	await PlayerMissionsInfos.getOfPlayer(freshPlayer.id);

	// The pet is locked with the player only when the outcome changes its love points
	const pet = randomOutcome[1].petLove ? await getAvailablePetEntity(freshPlayer) : null;

	let pendingFight: PendingBigEventFight | null = null;
	try {
		pendingFight = await withLockedEntities(
			[
				Player.lockKey(freshPlayer.id),
				PlayerMissionsInfo.lockKey(freshPlayer.id),
				...pet ? [PetEntity.lockKey(pet.id)] : []
			] as const,
			([
				lockedPlayer, , lockedPet
			]) => lockedPlayer.runWithTokenCapReference(() => applyLockedOutcomeUnderLock(
				lockedPlayer,
				{
					event,
					possibility,
					randomOutcome,
					time,
					pet: lockedPet ?? null,
					nextIntroVariant: getIntroVariantAfterOutcome(randomOutcome[1], traces.shownIntroVariant)
				},
				context,
				response
			))
		);
	}
	catch (e) {
		if (!(e instanceof LockedRowNotFoundError)) {
			throw e;
		}
		await handleLockLost(freshPlayer, context, response);
	}
	if (pendingFight) {
		// The fight blocks the player on its own, before the report unblocks them
		await startBigEventFight(await Players.getById(freshPlayer.id), pendingFight, context, response);
	}
	BlockingUtils.unblockPlayer(freshPlayer.keycloakId, BlockingConstants.REASONS.REPORT);
}

/**
 * @param event
 * @param player
 * @param time
 * @param context
 * @param response
 * @returns
 */
async function doEvent(event: BigEvent, player: Player, time: number, context: PacketContext, response: CrowniclesPacket[]): Promise<void> {
	const possibilities = await getOfferedPossibilities(event, player);

	const collector = new ReactionCollectorBigEvent(
		event.id,
		possibilities.map(possibility => ({ name: possibility[0] })),
		await event.getIntroVariant(player)
	);

	const endCallback: EndCallback = async (collector, response) => {
		const reaction = collector.getFirstReaction();

		// Without answer, the player gets the end possibility
		const possibilityName = reaction ? (reaction.reaction.data as ReactionCollectorBigEventPossibilityReaction).name : "end";
		const chosenPossibility = possibilities.find(possibility => possibility[0] === possibilityName);
		if (!chosenPossibility) {
			throw new Error(`The big event ${event.id} has no possibility ${possibilityName} for the player`);
		}
		await doPossibility(event, chosenPossibility, player, time, context, response);
	};

	const packet = new ReactionCollectorInstance(
		collector,
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId]
		},
		endCallback
	)
		.block(player.keycloakId, BlockingConstants.REASONS.REPORT)
		.build();

	response.push(packet);
}

/**
 * Do a random big event
 * @param context
 * @param response
 * @param player
 * @param forceSpecificEvent
 */
export async function doRandomBigEvent(
	context: PacketContext,
	response: CrowniclesPacket[],
	player: Player,
	forceSpecificEvent = -1
): Promise<void> {
	await completeMissionsBigEvent(player, response);
	const travelData = TravelTime.getTravelDataSimplified(player, new Date());
	let time = millisecondsToMinutes(travelData.playerTravelledTime);
	if (time > ReportConstants.TIME_LIMIT) {
		time = ReportConstants.TIME_LIMIT;
	}

	let event: BigEvent;

	// NextEvent is defined?
	if (player.nextEvent) {
		forceSpecificEvent = player.nextEvent;
	}

	if (forceSpecificEvent === -1 || !forceSpecificEvent) {
		const mapId = player.getDestinationId()!;
		const randomEvent = await BigEventDataController.instance.getRandomEvent(mapId, player);
		if (!randomEvent) {
			PacketUtils.pushInternalError(response, `No big event available on map ${mapId}`, {
				context: { keycloakId: player.keycloakId }
			});
			return;
		}
		event = randomEvent;
	}
	else {
		const forcedEvent = BigEventDataController.instance.getById(forceSpecificEvent);
		if (!forcedEvent) {
			PacketUtils.pushInternalError(response, `No big event with id ${forceSpecificEvent}`, {
				context: { keycloakId: player.keycloakId }
			});
			return;
		}
		event = forcedEvent;
	}
	await Maps.stopTravel(player);
	await doEvent(event, player, time, context, response);
}
