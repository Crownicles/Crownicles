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
import {
	Possibility, PossibilityEntry
} from "../../data/events/Possibility";
import {
	applyPossibilityOutcome,
	getIntroVariantAfterOutcome,
	getValidOutcomesForPlayer,
	PossibilityOutcomeEntry
} from "../../data/events/PossibilityOutcome";
import { verifyPossibilityOutcomeCondition } from "../../data/events/PossibilityOutcomeCondition";
import { verifyPossibilityCondition } from "../../data/events/PossibilityCondition";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../utils/BlockingUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import {
	EventChoiceEffects,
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
	BigEventFightDestination, PendingBigEventFight, startBigEventFight
} from "./ReportBigEventFightService";
import {
	Locked, LockedRowNotFoundError, withLockedEntities
} from "../../../../Lib/src/locks/withLockedEntities";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../database/game/models/PlayerMissionsInfo";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import PetEntity from "../database/game/models/PetEntity";
import { getAvailablePetEntity } from "../../data/events/OutcomePetRequirements";
import { EventTraces } from "../../data/events/EventTraces";
import { buildPendingTimeGainKey } from "../../data/events/OutcomeTimeGain";
import { InsufficientOutcomeMaterialsError } from "../../data/events/OutcomeMaterials";
import {
	bufferUntilCommit, runAfterCommit
} from "../../../../Lib/src/locks/scheduleAfterCommit";
import { notifyQuestStepOfBigEvent } from "../quests/Quests";
import { onEventEndedUnderLock } from "../alterations/PlayerAlterations";
import {
	getEventFightFleeingAffection, getFightAffectionWarning
} from "../alterations/AffectionFight";
import { InventorySlots } from "../database/game/models/InventorySlot";

/**
 * The possibility of a big event the player chose, with what the outcome needs
 */
type BigEventChoice = {
	event: BigEvent;
	possibility: PossibilityEntry;

	// Every possibility offered to the player
	possibilities: PossibilityEntry[];

	// Whether the player chose, rather than letting the time run out
	answered: boolean;

	// Minutes travelled, rewarded by the outcome
	time: number;
	eventStartDate: Date;
};

/**
 * The possibility the outcome comes from: an affection may draw it at random instead of the choice of the player
 */
type DrawnPossibility = {
	possibility: PossibilityEntry;
	randomChoiceAffectionId?: string;
};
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
 * @param outcomes
 * @param player
 * @param traces - The traces the player carries, as read by this occurrence of the event
 */
async function getPickableOutcomes(outcomes: Possibility["outcomes"], player: Player, traces: EventTraces): Promise<PossibilityOutcomeEntry[]> {
	const validOutcomes: PossibilityOutcomeEntry[] = [];
	for (const [key, outcome] of await getValidOutcomesForPlayer(outcomes, player, traces)) {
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
	const outcomes = await getPickableOutcomes(chosen[1].outcomes, freshPlayer, traces);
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
		outcomes: end ? await getPickableOutcomes(end[1].outcomes, freshPlayer, traces) : []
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
 * @param traces - The traces the event reads, its intro variant included: the outcomes may ask for them
 */
async function getOfferedPossibilities(event: BigEvent, player: Player, traces: EventTraces): Promise<PlayedPossibility[]> {
	const offered: PlayedPossibility[] = [];
	for (const possibility of await event.getPossibilities(player)) {
		const outcomes = await getPickableOutcomes(possibility[1].outcomes, player, traces);
		if (outcomes.length > 0) {
			offered.push({
				possibility, outcomes
			});
		}
	}
	return offered;
}

function leavesDestinationOpen([, outcome]: PossibilityOutcomeEntry): boolean {
	return !outcome.mapLink && !outcome.mapTypesDestination && !outcome.mapTypesExcludeDestination
		&& !outcome.goBackToPreviousMap && !outcome.forceStayInCity;
}

async function getChoiceEffects(player: Player, offered: PlayedPossibility[], date: Date): Promise<EventChoiceEffects> {
	const effects = player.getAffectionEffects(date);
	if (!effects) {
		return {};
	}
	const outcomes = offered.flatMap(choice => choice.outcomes);
	const warnings: EventChoiceEffects = {
		...effects.masksChoices ? { choicesMasked: true } : {},
		...effects.randomBigEventChoiceChance && offered.length > 1 ? { randomChoice: true } : {},
		...effects.randomDestination && outcomes.some(leavesDestinationOpen) ? { randomDestination: true } : {}
	};
	if (!outcomes.some(([, outcome]) => outcome.fight)) {
		return warnings;
	}
	if (getEventFightFleeingAffection(player, date)) {
		warnings.fleesFight = true;
		return warnings;
	}
	const { weapon } = await InventorySlots.getPlayerActiveObjects(player.id);
	const fight = getFightAffectionWarning(player, weapon.itemEnchantmentId);
	if (fight) {
		warnings.fight = fight;
	}
	return warnings;
}

/**
 * Only a possibility the player chose can be replaced, by another one
 */
function isChoiceDrawable(choice: BigEventChoice, otherPossibilities: PossibilityEntry[]): boolean {
	return choice.answered && otherPossibilities.length > 0;
}

/**
 * Whether the affection of the player draws the possibility at random this time
 */
function affectionDrawsTheChoice(player: Player, choice: BigEventChoice, otherPossibilities: PossibilityEntry[]): boolean {
	const chance = player.getAffectionEffects()?.randomBigEventChoiceChance;
	if (chance === undefined || !isChoiceDrawable(choice, otherPossibilities)) {
		return false;
	}
	return RandomUtils.crowniclesRandom.bool(chance);
}

/**
 * The possibility the outcome comes from: a drunk player sometimes sees another possibility drawn at random
 * @param player
 * @param choice
 */
export function drawPossibility(player: Player, choice: BigEventChoice): DrawnPossibility {
	const affection = player.getAffection();
	const otherPossibilities = choice.possibilities.filter(possibility => possibility[0] !== choice.possibility[0]);
	if (!affection || !affectionDrawsTheChoice(player, choice, otherPossibilities)) {
		return { possibility: choice.possibility };
	}
	return {
		possibility: RandomUtils.crowniclesRandom.pick(otherPossibilities),
		randomChoiceAffectionId: affection.id
	};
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
	if (!randomOutcome[1].timeGain) {
		return;
	}
	if (!Maps.isTravelling(lockedPlayer) || Maps.isArrived(lockedPlayer, new Date())) {
		return;
	}
	lockedPlayer.pendingTimeGain = buildPendingTimeGainKey({
		eventId: event.id,
		possibilityId: possibility[0],
		outcomeId: randomOutcome[0]
	});
}

/**
 * Everything the outcome of a big event needs to be applied under the lock of the player
 */
type BigEventOutcomeContext = {
	event: BigEvent;
	possibility: PossibilityEntry;
	randomOutcome: PossibilityOutcomeEntry;
	time: number;
	pet: Locked<PetEntity> | null;
	traces: EventTraces;
	eventStartDate: Date;
	randomChoiceAffectionId?: string;
};

/**
 * What the outcome left the player with: whether it died, where it goes next and the score of the fight to come
 */
type OutcomeAftermath = {
	isDead: boolean;
	destination: BigEventFightDestination;
	scoreAfterFight: number;
};

/**
 * The fight the outcome triggers, if the player survived the outcome
 * @param outcomeContext
 * @param aftermath
 */
function buildPendingFight(outcomeContext: BigEventOutcomeContext, aftermath: OutcomeAftermath): PendingBigEventFight | null {
	const {
		event, possibility, randomOutcome, eventStartDate
	} = outcomeContext;
	return randomOutcome[1].fight && !aftermath.isDead
		? {
			eventId: event.id,
			possibilityId: possibility[0],
			outcomeId: randomOutcome[0],
			fight: randomOutcome[1].fight,
			destination: aftermath.destination,
			eventStartDate,
			score: aftermath.scoreAfterFight
		}
		: null;
}

/**
 * Without a fight, the event ends with its outcome and the player goes on to its destination
 * @param lockedPlayer
 * @param ending
 * @param context
 * @param response
 */
async function endEventWithoutFightUnderLock(
	lockedPlayer: Locked<Player>,
	ending: OutcomeAftermath & Pick<BigEventOutcomeContext, "eventStartDate">,
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<void> {
	const {
		isDead, destination, eventStartDate
	} = ending;
	if (!isDead) {
		await onEventEndedUnderLock(lockedPlayer, eventStartDate, {
			response,
			notify: true
		});
	}

	/*
	 * If the player is dead but a forced map link is provided, teleport them there.
	 * Otherwise, only choose destination if player is alive.
	 */
	if (destination.newMapLink || !isDead) {
		await chooseDestination(context, lockedPlayer, destination.newMapLink, response, {
			mainPacket: false,
			allowStayInCity: destination.allowStayInCity,
			forceStayInCity: destination.forceStayInCity
		});
	}
}

class UnavailableOutcomeError extends Error {}

async function validateOutcomeUnderLock(player: Locked<Player>, outcome: BigEventOutcomeContext): Promise<void> {
	const {
		possibility, randomOutcome, pet, traces
	} = outcome;
	if (randomOutcome[1].petLove && (!pet || player.petId !== pet.id)) {
		throw new UnavailableOutcomeError("the selected pet is no longer available");
	}
	const [, choice] = possibility;
	if (choice.condition && !await verifyPossibilityCondition(choice.condition, player)) {
		throw new UnavailableOutcomeError("the selected possibility is no longer available");
	}
	const [id, selected] = randomOutcome;
	const eligible = await getPickableOutcomes({ [id]: selected }, player, traces);
	if (!eligible.length) {
		throw new UnavailableOutcomeError("the selected outcome is no longer available");
	}
}

/**
 * Body of the critical section: apply the outcome, persist the player,
 * log only after the row is durably saved. Runs under
 * `withLockedEntities([Player, PlayerMissionsInfo])`, plus the pet when the outcome changes its love points.
 * @returns the fight the outcome triggers, if the player survived it: the destination is then chosen after the fight
 */
async function applyLockedOutcomeUnderLock(
	lockedPlayer: Locked<Player>,
	outcomeContext: BigEventOutcomeContext,
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<PendingBigEventFight | null> {
	const {
		event, possibility, randomOutcome, time, pet, eventStartDate, traces, ...affectionChoice
	} = outcomeContext;
	await validateOutcomeUnderLock(lockedPlayer, outcomeContext);
	const nextIntroVariant = getIntroVariantAfterOutcome(randomOutcome[1], traces.shownIntroVariant);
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
		pet,
		...affectionChoice
	}, lockedPlayer, context, response);
	await notifyQuestStepOfBigEvent(response, lockedPlayer, event.id);

	const aftermath: OutcomeAftermath = {
		isDead: await lockedPlayer.killIfNeeded(response, NumberChangeReason.BIG_EVENT),
		destination: {
			newMapLink,
			allowStayInCity: randomOutcome[1].forceLeaveCity !== true,
			forceStayInCity: randomOutcome[1].forceStayInCity ?? false
		},
		scoreAfterFight
	};
	const pendingFight = buildPendingFight(outcomeContext, aftermath);
	if (!pendingFight) {
		await endEventWithoutFightUnderLock(lockedPlayer, {
			...aftermath,
			eventStartDate
		}, context, response);
	}
	await MissionsController.update(lockedPlayer, response, { missionId: "doReports" });
	await updateTagMissions(lockedPlayer, response, event, possibility, randomOutcome);

	if (!aftermath.isDead) {
		keepTimeGainForTheTripUnderLock(lockedPlayer, outcomeContext);
	}
	await lockedPlayer.save();

	await runAfterCommit(async () => {
		await crowniclesInstance?.logsDatabase.logBigEvent(lockedPlayer.keycloakId, event.id, possibility[0], {
			id: randomOutcome[0],
			introVariant: nextIntroVariant
		}).catch(error => CrowniclesLogger.errorWithObj(`Failed to log big event ${event.id} for player ${lockedPlayer.id}`, error));
	});

	return pendingFight;
}

/**
 * Fallback when the locked row or required materials vanished between read and lock: drop the
 * outcome but keep the Discord UI responsive by pushing the next
 * destination packet (#3760).
 */
async function skipUnavailableOutcome(freshPlayer: Player, context: PacketContext, response: CrowniclesPacket[], reason: string): Promise<void> {
	CrowniclesLogger.warn(
		`doPossibility: ${reason} for player ${freshPlayer.id} — skipping possibility outcome and advancing player to next destination`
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
 * Apply the outcome under the locks of the player, of its missions and of its pet when the outcome changes its love
 * points. When the locked row or the payment vanished, skip the outcome and offer a destination
 * @param freshPlayer
 * @param outcome
 * @param context
 * @param response
 * @returns the fight the outcome triggers, if the player survived it
 */
export async function applyOutcomeUnderLocks(
	freshPlayer: Player,
	outcome: Omit<BigEventOutcomeContext, "pet">,
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<PendingBigEventFight | null> {
	/*
	 * Ensure the PlayerMissionsInfo row exists before we acquire the lock —
	 * `applyPossibilityOutcome` (via `applyOutcomeGems`) and the nested
	 * `MissionsController.update` calls both rely on this row, and a missing
	 * row would otherwise force an INSERT inside the locked transaction.
	 */
	await PlayerMissionsInfos.getOfPlayer(freshPlayer.id);

	// The pet is locked with the player only when the outcome changes its love points
	const pet = outcome.randomOutcome[1].petLove ? await getAvailablePetEntity(freshPlayer) : null;

	try {
		return await withLockedEntities(
			[
				Player.lockKey(freshPlayer.id),
				PlayerMissionsInfo.lockKey(freshPlayer.id),
				...pet ? [PetEntity.lockKey(pet.id)] : []
			] as const,
			([
				lockedPlayer, , lockedPet
			]) => lockedPlayer.runWithTokenCapReference(async () => {
				let fight: PendingBigEventFight | null = null;
				await bufferUntilCommit(response, async packets => {
					fight = await applyLockedOutcomeUnderLock(lockedPlayer, {
						...outcome,
						pet: lockedPet ?? null
					}, context, packets);
				});
				return fight;
			})
		);
	}
	catch (e) {
		if (e instanceof InsufficientOutcomeMaterialsError || e instanceof UnavailableOutcomeError) {
			await skipUnavailableOutcome(freshPlayer, context, response, e.message);
			return null;
		}
		if (!(e instanceof LockedRowNotFoundError)) {
			throw e;
		}
		await skipUnavailableOutcome(freshPlayer, context, response, "locked row vanished");
		return null;
	}
}

/**
 * @param choice
 * @param player
 * @param context
 * @param response
 */
async function doPossibility(
	choice: BigEventChoice & { traces: EventTraces },
	player: Player,
	context: PacketContext,
	response: CrowniclesPacket[]
): Promise<void> {
	const {
		event, time, eventStartDate, traces
	} = choice;
	const freshPlayer = await Players.getOrRegister(player.keycloakId);

	if (isFirstReportEndChoice(event, choice.possibility)) {
		handleFirstReportEnd(event, choice.possibility, freshPlayer, response);
		BlockingUtils.unblockPlayer(freshPlayer.keycloakId, BlockingConstants.REASONS.REPORT);
		return;
	}
	const {
		possibility: drawnPossibility, ...affectionChoice
	} = drawPossibility(freshPlayer, choice);

	const played = await resolvePlayedPossibility(event, drawnPossibility, freshPlayer, traces);
	const randomOutcome = pickRandomOutcome(played, freshPlayer);

	const pendingFight = await applyOutcomeUnderLocks(freshPlayer, {
		event,
		possibility: played.possibility,
		randomOutcome,
		traces,
		time,
		eventStartDate,
		...affectionChoice
	}, context, response);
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
	const eventStartDate = new Date();
	const traces = await event.getTraces(player);
	const offered = await getOfferedPossibilities(event, player, traces);
	const possibilities = offered.map(choice => choice.possibility);

	const collector = new ReactionCollectorBigEvent(
		event.id,
		possibilities.map(possibility => ({ name: possibility[0] })),
		traces.shownIntroVariant,
		await getChoiceEffects(player, offered, eventStartDate)
	);

	const endCallback: EndCallback = async (collector, response) => {
		const reaction = collector.getFirstReaction();

		// Without answer, the player gets the end possibility
		const possibilityName = reaction ? (reaction.reaction.data as ReactionCollectorBigEventPossibilityReaction).name : "end";
		const chosenPossibility = possibilities.find(possibility => possibility[0] === possibilityName);
		if (!chosenPossibility) {
			throw new Error(`The big event ${event.id} has no possibility ${possibilityName} for the player`);
		}
		await doPossibility({
			event,
			traces,
			possibility: chosenPossibility,
			possibilities,
			answered: Boolean(reaction),
			time,
			eventStartDate
		}, player, context, response);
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

	const event = await selectBigEvent(player, player.nextEvent || forceSpecificEvent, response);
	if (!event) {
		return;
	}
	await Maps.stopTravel(player);
	await doEvent(event, player, time, context, response);
}

async function selectBigEvent(player: Player, eventId: number, response: CrowniclesPacket[]): Promise<BigEvent | undefined> {
	const forced = eventId !== -1 && Boolean(eventId);
	const mapId = player.getDestinationId();
	const event = forced
		? BigEventDataController.instance.getById(eventId)
		: mapId === null ? undefined : await BigEventDataController.instance.getRandomEvent(mapId, player);
	if (!event) {
		const message = forced ? `No big event with id ${eventId}` : `No big event available on map ${mapId}`;
		PacketUtils.pushInternalError(response, message, { context: { keycloakId: player.keycloakId } });
		return undefined;
	}
	return event;
}
