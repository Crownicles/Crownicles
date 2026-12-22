import Player from "../database/game/models/Player";
import {
	CollectionQuestId, QUEST_IDS, QUEST_UPDATE_KINDS, QuestConstants, QuestId, QuestStepId, QuestUpdateKind, StepQuestId
} from "../../../../Lib/src/constants/QuestConstants";
import {
	CollectionQuestProgress, QuestProgress, QuestStepObjective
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
import { LogsQuestRequests } from "../database/logs/requests/LogsQuestRequests";
import { PlayerSkyObservations } from "../database/game/models/PlayerSkyObservation";
import { PlayerSpecialItems } from "../database/game/models/PlayerSpecialItem";
import {
	SKY_EVENT_TYPES, SkyEventType
} from "../../../../Lib/src/constants/SkyConstants";
import { SPECIAL_ITEMS } from "../../../../Lib/src/types/SpecialItem";
import { getVeilStepObjectives } from "./VeilTalismanQuest";

type QuestStepCheck = () => boolean | Promise<boolean>;

/**
 * A step whose state the caller knows, whatever its trace says: the code completing a step logs it asynchronously
 */
type KnownStep = {
	stepId: string;
	done: boolean;
};

type StepQuestProgressComputer = (player: Player, knownStep?: KnownStep) => Promise<number>;

type CollectionQuestProgressComputer = (player: Player) => Promise<CollectionQuestProgress>;

export type SeedsQuestStepId = QuestStepId<typeof QUEST_IDS.SEEDS>;

export type SealedLetterQuestStepId = QuestStepId<typeof QUEST_IDS.SEALED_LETTER>;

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

type StepCompletion<Q extends StepQuestId> = (step: QuestStepId<Q>) => boolean | Promise<boolean>;

function withKnownStep<Q extends StepQuestId>(isStepCompleted: StepCompletion<Q>, knownStep?: KnownStep): StepCompletion<Q> {
	return step => knownStep?.stepId === step ? knownStep.done : isStepCompleted(step);
}

/**
 * Count the completed steps of a quest. Completing a step implies the previous ones are completed,
 * so the steps are checked from the last one and the checks of the earlier steps are skipped as soon as one is completed.
 */
async function countCompletedSteps<Q extends StepQuestId>(questId: Q, isStepCompleted: StepCompletion<Q>): Promise<number> {
	const steps = getQuestSteps(questId);
	for (let index = steps.length - 1; index >= 0; index--) {
		if (await isStepCompleted(steps[index])) {
			return index + 1;
		}
	}
	return 0;
}

/**
 * Count the steps of a quest done in their order: a step only counts once every previous one is done.
 * For a quest whose steps are independent objectives, where completing one says nothing of the others
 */
async function countStepsDoneInOrder<Q extends StepQuestId>(questId: Q, isStepCompleted: StepCompletion<Q>): Promise<number> {
	const steps = getQuestSteps(questId);
	for (let index = 0; index < steps.length; index++) {
		if (!await isStepCompleted(steps[index])) {
			return index;
		}
	}
	return steps.length;
}

async function computeExpeditionTalismansProgress(player: Player, knownStep?: KnownStep): Promise<number> {
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);
	const checks: Record<QuestStepId<typeof QUEST_IDS.EXPEDITION_TALISMANS>, QuestStepCheck> = {
		meetVelanna: async () => await LogsReadRequests.getSmallEventEncounterCount(player.keycloakId, SmallEventConstants.EXPEDITION_ADVICE.SMALL_EVENT_NAME) > 0,
		anchorTalisman: () => talismans.hasTalisman,
		successfulExpedition: async () => await LogsReadRequests.countSuccessfulExpeditions(player.keycloakId) > 0,
		cloneTalisman: () => talismans.hasCloneTalisman
	};
	return await countCompletedSteps(QUEST_IDS.EXPEDITION_TALISMANS, withKnownStep(step => checks[step](), knownStep));
}

async function computeSeedsProgress(player: Player, knownStep?: KnownStep): Promise<number> {
	const home = await Homes.getOfPlayer(player.id);
	const highestPlanted = home ? await HomeGardenSlots.getHighestPlantedId(home.id) : 0;
	return await countCompletedSteps(QUEST_IDS.SEEDS, withKnownStep(step => highestPlanted >= QuestConstants.SEEDS_STEP_PLANTS[step], knownStep));
}

/**
 * The steps of the sealed letter follow Sir Rowan, but a ranked fight, a guild or the island can come in any order:
 * they only count once the previous steps are done, so the student of Sir Rowan waits for a player who met him
 */
async function computeSealedLetterProgress(player: Player, knownStep?: KnownStep): Promise<number> {
	const {
		ROWAN_SMALL_EVENT, ROWAN_EVENT_ID, GUIDE_EVENT_ID, LESSONS
	} = QuestConstants.SEALED_LETTER;

	// Read once: the first two steps both count the encounters with Sir Rowan
	let rowanEncounters: Promise<number> | null = null;
	const countRowanEncounters = (): Promise<number> => {
		rowanEncounters ??= LogsReadRequests.getSmallEventEncounterCount(player.keycloakId, ROWAN_SMALL_EVENT);
		return rowanEncounters;
	};
	const checks: Record<SealedLetterQuestStepId, QuestStepCheck> = {
		meetRowan: async () => await countRowanEncounters() > 0 || await LogsReadRequests.getLastEventDate(player.keycloakId, ROWAN_EVENT_ID) !== null,
		threeLessons: async () => await countRowanEncounters() >= LESSONS,
		winPvp: async () => await LogsQuestRequests.countInitiatedRankedFightWins(player.keycloakId) > 0,
		joinGuild: async () => player.guildId !== null || await LogsQuestRequests.hasEverBeenInAGuild(player.keycloakId),
		fightIslandMonster: async () => await LogsQuestRequests.countPveFights(player.keycloakId) > 0,
		meetGuide: async () => await LogsReadRequests.getLastEventDate(player.keycloakId, GUIDE_EVENT_ID) !== null
	};
	return await countStepsDoneInOrder(QUEST_IDS.SEALED_LETTER, withKnownStep(step => checks[step](), knownStep));
}

/**
 * The sky notebook counts observations in their order of rarity: a step only counts once every previous one is done,
 * an observation made ahead being credited then
 */
async function computeSkyNotebookProgress(player: Player, knownStep?: KnownStep): Promise<number> {
	const observations = await PlayerSkyObservations.getOfPlayer(player.id);
	const hasObserved = (...types: SkyEventType[]): boolean => observations.some(observation => types.includes(observation.eventType));
	const checks: Record<QuestStepId<typeof QUEST_IDS.SKY_NOTEBOOK>, QuestStepCheck> = {
		meetAstronomer: () => PlayerSpecialItems.has(player.id, SPECIAL_ITEMS.TELESCOPE),
		observeAsteroid: () => hasObserved(SKY_EVENT_TYPES.RENDEZVOUS, SKY_EVENT_TYPES.GRAZER),
		observeHazardous: () => observations.some(observation => observation.hazardous),
		observeFullMoon: () => hasObserved(SKY_EVENT_TYPES.FULL_MOON),
		collectFireball: () => hasObserved(SKY_EVENT_TYPES.FIREBALL),
		observeAurora: () => hasObserved(SKY_EVENT_TYPES.AURORA),
		observeGrazer: () => hasObserved(SKY_EVENT_TYPES.GRAZER),
		observeEclipse: () => hasObserved(SKY_EVENT_TYPES.ECLIPSE)
	};
	return await countStepsDoneInOrder(QUEST_IDS.SKY_NOTEBOOK, withKnownStep(step => checks[step](), knownStep));
}

/**
 * The progress of the veil talisman quest is kept with the talismans, since Brann entrusts its steps one at a time
 */
async function computeVeilTalismanProgress(player: Player, knownStep?: KnownStep): Promise<number> {
	const { veilQuestStep } = await PlayerTalismansManager.getOfPlayer(player.id);
	const steps = getQuestSteps(QUEST_IDS.VEIL_TALISMAN);
	return await countStepsDoneInOrder(QUEST_IDS.VEIL_TALISMAN, withKnownStep(step => steps.indexOf(step) < veilQuestStep, knownStep));
}

const STEP_QUEST_PROGRESS_COMPUTERS: Record<StepQuestId, StepQuestProgressComputer> = {
	[QUEST_IDS.EXPEDITION_TALISMANS]: computeExpeditionTalismansProgress,
	[QUEST_IDS.SEEDS]: computeSeedsProgress,
	[QUEST_IDS.SEALED_LETTER]: computeSealedLetterProgress,
	[QUEST_IDS.VEIL_TALISMAN]: computeVeilTalismanProgress,
	[QUEST_IDS.SKY_NOTEBOOK]: computeSkyNotebookProgress
};

/**
 * Quests telling how far the player is in their current step
 */
const CURRENT_STEP_OBJECTIVES_READERS: Partial<Record<StepQuestId, (player: Player) => Promise<QuestStepObjective[] | undefined>>> = {
	[QUEST_IDS.VEIL_TALISMAN]: async player => await getVeilStepObjectives(player, await PlayerTalismansManager.getOfPlayer(player.id))
};

const COLLECTION_QUEST_PROGRESS_COMPUTERS: Record<CollectionQuestId, CollectionQuestProgressComputer> = {
	[QUEST_IDS.COOKING_RECIPES]: computeCookingRecipesQuestProgress
};

async function computeQuestProgress(player: Player, questId: QuestId): Promise<QuestProgress> {
	if (QuestProgressUtils.isCollectionQuestId(questId)) {
		return await COLLECTION_QUEST_PROGRESS_COMPUTERS[questId](player);
	}
	const currentStepObjectives = await CURRENT_STEP_OBJECTIVES_READERS[questId]?.(player);
	return {
		questId,
		stepsDone: await STEP_QUEST_PROGRESS_COMPUTERS[questId](player),
		...currentStepObjectives ? { currentStepObjectives } : {}
	};
}

/**
 * Progress of a player in a quest followed by steps, obtained or not
 */
export async function getQuestProgress(player: Player, questId: StepQuestId): Promise<number> {
	return await STEP_QUEST_PROGRESS_COMPUTERS[questId](player);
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
 * Tell the player that a step of a quest was just completed, when it makes the quest progress, with the progress it reaches.
 * Must only be called by the code completing the step, the first time it is completed: the step is then considered done
 * even if its trace (a log written asynchronously) is not readable yet.
 * Nothing is sent when the quest does not progress: a later step of a quest whose steps imply the previous ones was already
 * completed, or a previous step of a quest followed in order is still missing.
 */
export async function notifyQuestStepCompleted<Q extends StepQuestId>(
	response: CrowniclesPacket[],
	player: Player,
	questStep: QuestStepReference<Q>
): Promise<void> {
	const steps = getQuestSteps(questStep.questId);
	const computeProgress = STEP_QUEST_PROGRESS_COMPUTERS[questStep.questId];
	const [stepsDoneWithoutStep, stepsDoneWithStep] = await Promise.all([
		computeProgress(player, {
			stepId: questStep.stepId, done: false
		}),
		computeProgress(player, {
			stepId: questStep.stepId, done: true
		})
	]);
	if (stepsDoneWithStep <= stepsDoneWithoutStep) {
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

/**
 * Step of the sealed letter quest completed by playing a big event, which a player only plays once
 */
const SEALED_LETTER_STEPS_OF_BIG_EVENTS: Readonly<Partial<Record<number, SealedLetterQuestStepId>>> = {
	[QuestConstants.SEALED_LETTER.ROWAN_EVENT_ID]: "meetRowan",
	[QuestConstants.SEALED_LETTER.GUIDE_EVENT_ID]: "meetGuide"
};

/**
 * Tell the player about the quest step the big event they just played completed, if any
 */
export async function notifyQuestStepOfBigEvent(response: CrowniclesPacket[], player: Player, eventId: number): Promise<void> {
	const stepId = SEALED_LETTER_STEPS_OF_BIG_EVENTS[eventId];
	if (stepId) {
		await notifyQuestStepCompleted(response, player, {
			questId: QUEST_IDS.SEALED_LETTER,
			stepId
		});
	}
}

/**
 * Tell the player about the step of the sealed letter quest an encounter with Sir Rowan on the roads completed: meeting him,
 * unless the event of Boug-Coton already did, or his third lesson
 * @param encounterCount - Encounters with Sir Rowan on the roads, this one included
 */
export async function notifyRowanEncounter(response: CrowniclesPacket[], player: Player, encounterCount: number): Promise<void> {
	const {
		ROWAN_EVENT_ID, LESSONS
	} = QuestConstants.SEALED_LETTER;
	if (encounterCount === LESSONS) {
		await notifyQuestStepCompleted(response, player, {
			questId: QUEST_IDS.SEALED_LETTER,
			stepId: "threeLessons"
		});
	}
	else if (encounterCount === 1 && await LogsReadRequests.getLastEventDate(player.keycloakId, ROWAN_EVENT_ID) === null) {
		await notifyQuestStepCompleted(response, player, {
			questId: QUEST_IDS.SEALED_LETTER,
			stepId: "meetRowan"
		});
	}
}
