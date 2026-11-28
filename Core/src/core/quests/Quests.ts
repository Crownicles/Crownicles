import Player from "../database/game/models/Player";
import {
	CollectionQuestId, QUEST_IDS, QUEST_UPDATE_KINDS, QuestConstants, QuestId, QuestStepId, QuestUpdateKind, StepQuestId
} from "../../../../Lib/src/constants/QuestConstants";
import {
	CollectionQuestProgress, QuestProgress
} from "../../../../Lib/src/types/QuestProgress";
import { PlayerTalismansManager } from "../database/game/models/PlayerTalismans";
import { LogsReadRequests } from "../database/logs/LogsReadRequests";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { Homes } from "../database/game/models/Home";
import { HomeGardenSlots } from "../database/game/models/HomeGardenSlot";
import { PlantId } from "../../../../Lib/src/constants/PlantConstants";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";
import { computeCookingRecipesQuestProgress } from "./CookingRecipesQuest";

type QuestStepCheck = () => boolean | Promise<boolean>;

type StepQuestProgressComputer = (player: Player) => Promise<number>;

type CollectionQuestProgressComputer = (player: Player) => Promise<CollectionQuestProgress>;

export type SeedsQuestStepId = QuestStepId<typeof QUEST_IDS.SEEDS>;

/**
 * A step of a given quest
 */
export type QuestStepReference<Q extends StepQuestId> = {
	questId: Q;
	stepId: QuestStepId<Q>;
};

function getQuestSteps<Q extends StepQuestId>(questId: Q): readonly QuestStepId<Q>[] {
	return QuestConstants.STEPS[questId];
}

/**
 * Count the completed steps of a quest. Completing a step implies the previous ones are completed,
 * so the steps are checked from the last one and the checks of the earlier steps are skipped as soon as one is completed.
 */
async function countCompletedSteps<Q extends StepQuestId>(questId: Q, isStepCompleted: (step: QuestStepId<Q>) => boolean | Promise<boolean>): Promise<number> {
	const steps = getQuestSteps(questId);
	for (let index = steps.length - 1; index >= 0; index--) {
		if (await isStepCompleted(steps[index])) {
			return index + 1;
		}
	}
	return 0;
}

async function computeExpeditionTalismansProgress(player: Player): Promise<number> {
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	const checks: Record<QuestStepId<typeof QUEST_IDS.EXPEDITION_TALISMANS>, QuestStepCheck> = {
		meetVelanna: async () => await LogsReadRequests.getSmallEventEncounterCount(player.keycloakId, SmallEventConstants.EXPEDITION_ADVICE.SMALL_EVENT_NAME) > 0,
		anchorTalisman: () => talismans.hasTalisman,
		successfulExpedition: async () => await LogsReadRequests.countSuccessfulExpeditions(player.keycloakId) > 0,
		cloneTalisman: () => talismans.hasCloneTalisman
	};
	return await countCompletedSteps(QUEST_IDS.EXPEDITION_TALISMANS, step => checks[step]());
}

async function computeSeedsProgress(player: Player): Promise<number> {
	const home = await Homes.getOfPlayer(player.id);
	const highestPlanted = home ? await HomeGardenSlots.getHighestPlantedId(home.id) : 0;
	return await countCompletedSteps(QUEST_IDS.SEEDS, step => highestPlanted >= QuestConstants.SEEDS_STEP_PLANTS[step]);
}

const STEP_QUEST_PROGRESS_COMPUTERS: Record<StepQuestId, StepQuestProgressComputer> = {
	[QUEST_IDS.EXPEDITION_TALISMANS]: computeExpeditionTalismansProgress,
	[QUEST_IDS.SEEDS]: computeSeedsProgress
};

const COLLECTION_QUEST_PROGRESS_COMPUTERS: Record<CollectionQuestId, CollectionQuestProgressComputer> = {
	[QUEST_IDS.COOKING_RECIPES]: computeCookingRecipesQuestProgress
};

async function computeQuestProgress(player: Player, questId: QuestId): Promise<QuestProgress> {
	if (QuestProgressUtils.isCollectionQuestId(questId)) {
		return await COLLECTION_QUEST_PROGRESS_COMPUTERS[questId](player);
	}
	return {
		questId,
		stepsDone: await STEP_QUEST_PROGRESS_COMPUTERS[questId](player)
	};
}

/**
 * Progress of a player in the quests they obtained, a quest being obtained with its first progress.
 * Quests grant nothing by themselves: their progress is read from the state the game already keeps
 */
export async function getObtainedQuestsProgress(player: Player): Promise<QuestProgress[]> {
	const quests = await Promise.all(Object.values(QUEST_IDS)
		.map(questId => computeQuestProgress(player, questId)));
	return quests.filter(QuestProgressUtils.isObtained);
}

/**
 * Whether completing a step obtains, makes progress in or completes its quest
 */
function getStepQuestUpdateKind(stepsDone: number, stepCount: number): QuestUpdateKind {
	if (stepsDone >= stepCount) {
		return QUEST_UPDATE_KINDS.COMPLETED;
	}
	return stepsDone === 1 ? QUEST_UPDATE_KINDS.OBTAINED : QUEST_UPDATE_KINDS.PROGRESSED;
}

/**
 * Step of the seeds quest completed by planting a plant for the first time
 */
export function getSeedsQuestStepOfPlant(plantId: PlantId | 0): SeedsQuestStepId | undefined {
	return getQuestSteps(QUEST_IDS.SEEDS)
		.find(step => QuestConstants.SEEDS_STEP_PLANTS[step] === plantId);
}

/**
 * Tell the player that a step of a quest was just completed, when it makes the quest progress.
 * Must only be called by the code completing the step, the first time it is completed: the step is then considered done
 * even if its trace (a log written asynchronously) is not readable yet.
 * Nothing is sent when a later step was already completed, since the quest does not progress.
 */
export async function notifyQuestStepCompleted<Q extends StepQuestId>(
	response: CrowniclesPacket[],
	player: Player,
	questStep: QuestStepReference<Q>
): Promise<void> {
	const steps = getQuestSteps(questStep.questId);
	const stepsDoneWithStep = steps.indexOf(questStep.stepId) + 1;
	if (await STEP_QUEST_PROGRESS_COMPUTERS[questStep.questId](player) > stepsDoneWithStep) {
		return;
	}
	response.push(makePacket(QuestUpdatedPacket, {
		keycloakId: player.keycloakId,
		quest: {
			questId: questStep.questId,
			stepsDone: stepsDoneWithStep
		},
		update: getStepQuestUpdateKind(stepsDoneWithStep, steps.length)
	}));
}
