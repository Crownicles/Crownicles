/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import {
	SmallEventExecutionContext, SmallEventFuncs
} from "../../data/SmallEvent";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ARENA_VETERAN_INTERACTIONS, SmallEventArenaVeteranPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import { VeilTalismanConstants } from "../../../../Lib/src/constants/VeilTalismanConstants";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import Player from "../database/game/models/Player";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { Materials } from "../database/game/models/Material";
import {
	PlayerTalismans, PlayerTalismansManager
} from "../database/game/models/PlayerTalismans";
import { LogsReadRequests } from "../database/logs/LogsReadRequests";
import { Maps } from "../maps/Maps";
import {
	areObjectivesReached, getCurrentVeilStep, getVeilStepObjectives
} from "../quests/VeilTalismanQuest";
import { completeVeilStepUnderLock } from "../quests/VeilTalismanSteps";
import {
	getDuelObstacle, offerDuel
} from "../quests/VeilTalismanDuel";
import { giveConsolationTokensUnderLock } from "./talismanConsolation";

function pushInteraction(response: CrowniclesPacket[], packet: SmallEventArenaVeteranPacket): void {
	response.push(makePacket(SmallEventArenaVeteranPacket, packet));
}

function countEncounters(player: Player, since?: Date): Promise<number> {
	return LogsReadRequests.getSmallEventEncounterCount(player.keycloakId, VeilTalismanConstants.SMALL_EVENT_NAME, since);
}

/**
 * Brann entrusts the current step: only what is done from now on counts for it
 */
async function entrustCurrentStep(player: Locked<Player>, talismans: PlayerTalismans, response: CrowniclesPacket[]): Promise<void> {
	const objectives = await getVeilStepObjectives(player, talismans);
	pushInteraction(response, {
		interaction: ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED,
		stepId: getCurrentVeilStep(talismans),
		...objectives ? { objectives } : {}
	});
}

/**
 * Brann tells his story during the first encounters, then entrusts his first task to an experienced enough player
 */
async function tellStoryUnderLock(player: Locked<Player>, talismans: PlayerTalismans, response: CrowniclesPacket[]): Promise<void> {
	if (talismans.veilQuestStep === 0) {
		pushInteraction(response, {
			interaction: ARENA_VETERAN_INTERACTIONS.INTRO, introNumber: 1
		});
		await completeVeilStepUnderLock(player, talismans, response);
		return;
	}

	// The current encounter is already logged
	const encounterCount = await countEncounters(player);
	if (encounterCount <= VeilTalismanConstants.INTRO_ENCOUNTERS) {
		pushInteraction(response, {
			interaction: ARENA_VETERAN_INTERACTIONS.INTRO, introNumber: encounterCount
		});
		return;
	}
	if (player.level < VeilTalismanConstants.MIN_LEVEL) {
		pushInteraction(response, {
			interaction: ARENA_VETERAN_INTERACTIONS.LEVEL_TOO_LOW,
			levelTooLow: {
				playerLevel: player.level,
				tokens: await giveConsolationTokensUnderLock(player, response)
			}
		});
		return;
	}
	talismans.veilQuestStepDate = new Date();
	await talismans.save();
	await entrustCurrentStep(player, talismans, response);
}

/**
 * Take the materials of the current step, if it asks for some
 * @returns Whether the step can be validated: a step without materials always can
 */
async function takeMaterials(player: Locked<Player>, talismans: PlayerTalismans): Promise<boolean> {
	const step = getCurrentVeilStep(talismans);
	if (step !== "veilWeave" && step !== "crystals") {
		return true;
	}
	return await Materials.consumeMaterials(player.id, [...VeilTalismanConstants.MATERIALS[step]]);
}

/**
 * Brann validates the current task and entrusts the next one, or reminds the player of what is left to do
 */
async function checkTaskUnderLock(player: Locked<Player>, talismans: PlayerTalismans, execution: SmallEventExecutionContext): Promise<void> {
	const { response } = execution;
	if (getCurrentVeilStep(talismans) === "duel") {
		const obstacle = getDuelObstacle(player, execution.playerActiveObjects);
		if (obstacle) {
			pushInteraction(response, { interaction: obstacle });
			return;
		}

		// The current encounter is already logged
		const encounterCount = await countEncounters(player, talismans.veilQuestStepDate ?? undefined);
		offerDuel(player, execution, encounterCount > 1);
		return;
	}
	const objectives = await getVeilStepObjectives(player, talismans);
	if (!areObjectivesReached(objectives) || !await takeMaterials(player, talismans)) {
		pushInteraction(response, {
			interaction: ARENA_VETERAN_INTERACTIONS.REMINDER,
			stepId: getCurrentVeilStep(talismans),
			...objectives ? { objectives } : {}
		});
		return;
	}
	await completeVeilStepUnderLock(player, talismans, response);
	await entrustCurrentStep(player, talismans, response);
}

async function executeSmallEvent(player: Locked<Player>, execution: SmallEventExecutionContext): Promise<void> {
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	if (talismans.hasVeilTalisman || !getCurrentVeilStep(talismans)) {
		pushInteraction(execution.response, { interaction: ARENA_VETERAN_INTERACTIONS.ADVICE });
	}
	else if (talismans.veilQuestStepDate) {
		await checkTaskUnderLock(player, talismans, execution);
	}
	else {
		await tellStoryUnderLock(player, talismans, execution.response);
	}
}

/**
 * Brann is guaranteed to a player he has something new to give to: his first task once his story is told, the validation
 * of a finished task, or the duel when the player can fight it. The duel can be refused or lost: he is then guaranteed once
 * a day, so that he does not take the place of the other guaranteed small events on every path
 */
async function isBrannGuaranteed(player: Player): Promise<boolean> {
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	if (talismans.hasVeilTalisman || talismans.veilQuestStep === 0) {
		return false;
	}
	if (!talismans.veilQuestStepDate) {
		return player.level >= VeilTalismanConstants.MIN_LEVEL && await countEncounters(player) >= VeilTalismanConstants.INTRO_ENCOUNTERS;
	}
	if (getCurrentVeilStep(talismans) === "duel") {
		const lastDay = Date.now() - VeilTalismanConstants.DUEL_GUARANTEE_DELAY_MS;
		return await countEncounters(player, new Date(Math.max(talismans.veilQuestStepDate.valueOf(), lastDay))) === 0
			&& getDuelObstacle(player, await InventorySlots.getPlayerActiveObjects(player.id)) === null;
	}
	return areObjectivesReached(await getVeilStepObjectives(player, talismans));
}

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,
	executeSmallEvent,
	isGuaranteed: isBrannGuaranteed
};
