export const QUEST_IDS = {
	EXPEDITION_TALISMANS: "expeditionTalismans",
	SEEDS: "seeds",
	SEALED_LETTER: "sealedLetter",
	COOKING_RECIPES: "cookingRecipes",
	VEIL_TALISMAN: "veilTalisman",
	SKY_NOTEBOOK: "skyNotebook"
} as const;
export type QuestId = typeof QUEST_IDS[keyof typeof QUEST_IDS];

export const QUEST_UPDATE_KINDS = {
	OBTAINED: "obtained",
	PROGRESSED: "progressed",
	COMPLETED: "completed"
} as const;
export type QuestUpdateKind = typeof QUEST_UPDATE_KINDS[keyof typeof QUEST_UPDATE_KINDS];

export type QuestStepObjective = {
	done: number;
	required: number;

	/** Material to gather, absent when the step counts something else. */
	materialId?: number;
};

/** A quest made of steps done in order. */
export type StepQuestProgress = {
	kind: "steps";
	questId: QuestId;

	/** Every step of the quest, in order. */
	steps: string[];
	stepsDone: number;

	/** How far the player is in the current step, when it is counted. */
	currentStepObjectives?: QuestStepObjective[];

	/** Values of the game the current step quotes (levels, prices...), by interpolation name. */
	hintValues: Record<string, number>;
};

export type QuestCategoryProgress = {
	categoryId: string;
	found: number;
	total: number;

	/** Level, number of missions or price finding the next item takes, when it depends on one. */
	nextRequirement?: number;
};

/** A quest made of categories filled side by side. */
export type CollectionQuestProgress = {
	kind: "collection";
	questId: QuestId;
	found: number;
	total: number;
	categories: QuestCategoryProgress[];
};

export type QuestProgress = StepQuestProgress | CollectionQuestProgress;
