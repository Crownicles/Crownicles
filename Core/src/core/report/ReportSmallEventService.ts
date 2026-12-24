import {
	CrowniclesPacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { Player } from "../database/game/models/Player";
import { MissionsController } from "../missions/MissionsController";
import { withLockedPlayerAndMissionsSafe } from "../utils/withLockedPlayerAndMissionsSafe";
import {
	SmallEventDataController, SmallEventExecutionContext, SmallEventFuncs
} from "../../data/SmallEvent";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { PacketUtils } from "../utils/PacketUtils";
import { PlayerSmallEvents } from "../database/game/models/PlayerSmallEvent";
import { crowniclesInstance } from "../../app";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	ReactionCollectorController, ReactionCollectorInstance
} from "../utils/ReactionsCollector";
import { SmallEventPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventPacket";
import { Scenery } from "../../../../Lib/src/types/Biome";
import { ShownGear } from "../../../../Lib/src/types/ShownGear";
import { getShownGear } from "../utils/ShownGearUtils";
import { Maps } from "../maps/Maps";
import { ReactionCollectorCreationPacket } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	applySpreadHealthLossUnderLock, onEventEndedUnderLock
} from "../alterations/PlayerAlterations";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import {
	PlayerMissionsInfo, PlayerMissionsInfos
} from "../database/game/models/PlayerMissionsInfo";
import {
	hiddenSmallEvents, teachingSmallEvent
} from "../onboarding/OnboardingSmallEvents";

/**
 * Small event eligibility result
 */
export interface SmallEventEligibility {
	key: string;
	rarity: number;
}

/**
 * Check if a small event can be executed
 */
async function checkSmallEventEligibility(
	key: string,
	player: Player,
	execution: SmallEventExecutionContext
): Promise<SmallEventEligibility | null> {
	const smallEvent = SmallEventDataController.getSmallEventFunction(key);
	if (!smallEvent) {
		PacketUtils.pushInternalError(execution.response, `Small event ${key} doesn't export its functions`);
		return null;
	}

	if (!await smallEvent.canBeExecuted(player, execution.playerActiveObjects)) {
		return null;
	}

	const weightMultiplier = await smallEvent.getWeightMultiplier?.(player) ?? 1;
	return {
		key,
		rarity: SmallEventDataController.instance.getById(key)!.rarity * weightMultiplier
	};
}

/**
 * Get all eligible small events for a player
 */
async function getEligibleSmallEvents(
	player: Player,
	execution: SmallEventExecutionContext,
	hidden: readonly string[]
): Promise<SmallEventEligibility[]> {
	const keys = SmallEventDataController.instance.getKeys().filter(key => !hidden.includes(key));
	const eligibleEvents: SmallEventEligibility[] = [];

	for (const key of keys) {
		const eligibility = await checkSmallEventEligibility(key, player, execution);
		if (eligibility) {
			eligibleEvents.push(eligibility);
		}
	}

	return eligibleEvents;
}

/**
 * Select a random small event based on rarity weights
 */
function selectRandomSmallEvent(eligibleEvents: SmallEventEligibility[]): string | null {
	const totalRarity = eligibleEvents.reduce((sum, e) => sum + e.rarity, 0);
	const randomNb = RandomUtils.randInt(1, totalRarity + 1);

	let sum = 0;
	for (const event of eligibleEvents) {
		sum += event.rarity;
		if (sum >= randomNb) {
			return event.key;
		}
	}

	return null;
}

/**
 * Whether an eligible small event is guaranteed to happen now: it declares so, and did not already happen on the path
 * (a player who just met it, e.g. for an introduction, is not forced to meet it again)
 */
async function isSmallEventGuaranteed(player: Player, key: string): Promise<boolean> {
	const isGuaranteed = SmallEventDataController.getSmallEventFunction(key)?.isGuaranteed;
	if (!isGuaranteed || await PlayerSmallEvents.playerSmallEventCount(player.id, key) > 0) {
		return false;
	}
	return await isGuaranteed(player);
}

/**
 * First eligible small event guaranteed to happen now, if any. Guarantees only apply to the small event following the
 * first ones of a path, so a path has at most one guaranteed small event and the checks are skipped the rest of the time.
 */
export async function findGuaranteedSmallEvent(player: Player, eligibleEvents: SmallEventEligibility[]): Promise<string | null> {
	if (await PlayerSmallEvents.countSmallEventsOfPlayer(player.id) !== SmallEventConstants.GUARANTEED_AFTER_SMALL_EVENTS) {
		return null;
	}
	for (const event of eligibleEvents) {
		if (await isSmallEventGuaranteed(player, event.key)) {
			return event.key;
		}
	}
	return null;
}

/**
 * Get the guaranteed small event if there is one, or else a random small event key based on rarity weighting
 */
async function getRandomSmallEvent(
	player: Player,
	execution: SmallEventExecutionContext,
	hidden: readonly string[]
): Promise<string | null> {
	const eligibleEvents = await getEligibleSmallEvents(player, execution, hidden);

	if (eligibleEvents.length === 0) {
		return null;
	}

	return await findGuaranteedSmallEvent(player, eligibleEvents) ?? selectRandomSmallEvent(eligibleEvents);
}

/**
 * Load and execute a small event module
 */
async function loadAndExecuteSmallEvent(
	event: string,
	player: Player,
	execution: SmallEventExecutionContext
): Promise<void> {
	const filename = `${event}.js`;
	const smallEvent = SmallEventDataController.getSmallEventFunction(event);
	if (!smallEvent) {
		PacketUtils.pushInternalError(execution.response, `Small event file ${filename} doesn't exist`);
		return;
	}

	try {
		await crowniclesInstance.logsDatabase.logSmallEvent(player.keycloakId, event);

		await runSmallEventUnderLock(player, event, smallEvent, execution);
	}
	catch (e) {
		PacketUtils.pushInternalError(execution.response, `Error while executing ${filename} small event`, { cause: e });
	}
}

/**
 * Run the small event implementation and the subsequent mission update
 * inside a single Player row lock. The fresh `PlayerSmallEvent` row is
 * inserted *inside* the same critical section so the record + the body
 * mutations form a single atomic unit (and a concurrent report racing
 * for the same player observes either both writes or neither). All
 * `player.save()` invoked transitively inherit the surrounding
 * transaction through cls-hooked, so concurrent reports for the same
 * player are serialised on the database side. Small events that defer
 * their mutations to a later collector callback acquire the lock for
 * their setup phase only — the deferred callback re-locks itself
 * (handled per file in PR-H2). Rows the small event mutates besides the
 * player (`getAdditionalLockKeys`, e.g. the home) join the same lock set,
 * so that it keeps the canonical order.
 */
async function runSmallEventUnderLock(
	player: Locked<Player>,
	event: string,
	smallEvent: SmallEventFuncs,
	execution: SmallEventExecutionContext
): Promise<void> {
	const additionalLockKeys = await smallEvent.getAdditionalLockKeys?.(player) ?? [];
	await withLockedPlayerAndMissionsSafe(player, "runSmallEventUnderPlayerLock", async lockedPlayer => {
		/*
		 * Insert the small-event record BEFORE the body so it is affected
		 * by timeTravel() when the event mutates it. Same transaction as
		 * the body, so a concurrent racer never observes a half-applied
		 * effect (record present but body not yet committed, or vice-versa).
		 */
		const eventStartDate = new Date();
		const smallEventRecord = PlayerSmallEvents.createPlayerSmallEvent(lockedPlayer.id, event, eventStartDate.valueOf());
		await smallEventRecord.save();
		await applySpreadHealthLossUnderLock(lockedPlayer, execution.response, eventStartDate);
		const packetsBefore = execution.response.length;

		// Read before the small event runs: it may send the player elsewhere
		const sceneries = Maps.getSceneriesAround(lockedPlayer);
		const told: ToldContext = {
			sceneries, gear: getShownGear(lockedPlayer, execution.playerActiveObjects)
		};
		await smallEvent.executeSmallEvent(lockedPlayer, {
			...execution, sceneries
		});
		await lockedPlayer.save();
		await MissionsController.update(lockedPlayer, execution.response, { missionId: "doReports" });

		// An interactive small event plays its outcome once the player answers: the affection lives it before the event ends for it
		const smallEventPackets = execution.response.slice(packetsBefore);
		setToldContext(smallEventPackets, told);
		const collector = getCollectorStartedBy(smallEventPackets);
		if (collector) {
			collector.afterEnd(async response => {
				setToldContext(response, told);
				await endInteractiveSmallEvent(lockedPlayer, eventStartDate, response);
			});
			return;
		}
		await onEventEndedUnderLock(lockedPlayer, eventStartDate, {
			response: execution.response,
			notify: true
		});
	}, additionalLockKeys);
}

/**
 * What the texts of a small event adapt to: the place, and the equipment of the player
 */
type ToldContext = {
	sceneries: Scenery[];
	gear: ShownGear;
};

/**
 * Tell the front-end what its small event texts adapt to, whether a packet or a collector tells them
 * @param packets - The packets the small event pushed
 * @param told
 */
function setToldContext(packets: CrowniclesPacket[], told: ToldContext): void {
	for (const packet of packets) {
		if (packet instanceof SmallEventPacket || packet instanceof ReactionCollectorCreationPacket) {
			packet.gear = told.gear;
			if (told.sceneries.length > 0) {
				packet.sceneries = told.sceneries;
			}
		}
	}
}

/**
 * The collector a small event started to wait for the answer of the player, if any
 * @param packets - The packets the small event pushed
 */
function getCollectorStartedBy(packets: CrowniclesPacket[]): ReactionCollectorInstance | null {
	const creationPacket = packets.find(packet => packet instanceof ReactionCollectorCreationPacket);
	return creationPacket ? ReactionCollectorController.getRunning(creationPacket) : null;
}

/**
 * End an interactive small event for the affection of the player, once its outcome is played
 * @param player
 * @param eventStartDate
 * @param response
 */
async function endInteractiveSmallEvent(player: Player, eventStartDate: Date, response: CrowniclesPacket[]): Promise<void> {
	await withLockedPlayerAndMissionsSafe(player, "endInteractiveSmallEvent", async lockedPlayer => {
		await onEventEndedUnderLock(lockedPlayer, eventStartDate, {
			response,
			notify: true
		});
	});
}

/**
 * The small event to play now, whatever the wait between two small events: the one a test command forces, or the time
 * gain of the big event outcome that started the trip, told at its first report once the player is free to move
 * @param player
 * @param forced - The small event a test command forces, if any
 * @param currentEffectFinished - Whether the alteration of the player is over
 */
export function getSmallEventToForce(player: Player, forced: string | null, currentEffectFinished: boolean): string | null {
	if (forced) {
		return forced;
	}
	return player.pendingTimeGain && currentEffectFinished ? SmallEventConstants.OUTCOME_TIME_GAIN : null;
}

/**
 * During the first campaign missions, the stop that teaches the current mission comes once per trip
 */
async function teachingStop(
	player: Player,
	missionInfo: PlayerMissionsInfo,
	execution: SmallEventExecutionContext
): Promise<string | null> {
	const key = teachingSmallEvent(missionInfo, execution.playerActiveObjects);
	if (!key || await PlayerSmallEvents.playerSmallEventCount(player.id, key) > 0) {
		return null;
	}
	return await checkSmallEventEligibility(key, player, execution) ? key : null;
}

/**
 * Executes a small event
 */
export async function executeSmallEvent(
	response: CrowniclesPacket[],
	player: Player,
	context: PacketContext,
	forced: string | null
): Promise<void> {
	const execution: SmallEventExecutionContext = {
		response,
		context,
		playerActiveObjects: await InventorySlots.getPlayerActiveObjects(player.id)
	};

	const missionInfo = await PlayerMissionsInfos.getOfPlayer(player.id);

	// Pick a random event or use forced one
	const event = forced
		?? await teachingStop(player, missionInfo, execution)
		?? await getRandomSmallEvent(player, execution, hiddenSmallEvents(player, missionInfo));

	if (!event) {
		PacketUtils.pushInternalError(response, "No small event can be executed", {
			context: { keycloakId: player.keycloakId }
		});
		return;
	}

	await loadAndExecuteSmallEvent(event, player, execution);
}
