import {
	CollectionQuestCategoryId, CollectionQuestId, StepQuestId
} from "../constants/QuestConstants";

/**
 * Something to gather or to repeat to complete a step, with how far the player is
 */
export type QuestStepObjective = {
	done: number;
	required: number;

	/** Material to gather, absent when the step counts something else */
	materialId?: number;
};

/**
 * Progress of a player in a quest made of ordered steps
 */
export type StepQuestProgress = {
	questId: StepQuestId;

	/** Number of steps completed, between 0 and the step count of the quest */
	stepsDone: number;

	/** How far the player is in the current step, when the quest counts it */
	currentStepObjectives?: QuestStepObjective[];
};

/**
 * Progress of a player in a category of a collection quest
 */
export type QuestCategoryProgress = {
	categoryId: CollectionQuestCategoryId;

	/** Number of items of the category the player found */
	found: number;

	/** Number of items the category holds */
	total: number;

	/**
	 * Value the player has to reach to find the next item of the category: a level, a number of missions or a price, depending on the category.
	 * Absent once the category is completed, or when finding its next item does not depend on a value
	 */
	nextRequirement?: number;
};

/**
 * Progress of a player in a quest made of categories progressing side by side
 */
export type CollectionQuestProgress = {
	questId: CollectionQuestId;

	/** Number of items of the quest the player found, an item held by several categories counting once */
	found: number;

	/** Number of items of the quest, an item held by several categories counting once */
	total: number;

	/** Progress in each category of the quest, in the order they are displayed */
	categories: QuestCategoryProgress[];
};

/**
 * Progress of a player in a quest
 */
export type QuestProgress = StepQuestProgress | CollectionQuestProgress;

/**
 * How far a quest is, whatever it counts
 */
export type QuestProgression = {
	count: number;
	max: number;
};
