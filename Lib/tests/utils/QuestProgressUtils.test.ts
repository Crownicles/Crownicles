import {
	describe, expect, it
} from "vitest";
import { QuestProgressUtils } from "../../src/utils/QuestProgressUtils";
import {
	COOKING_RECIPES_QUEST_SOURCES, QUEST_IDS, QuestConstants
} from "../../src/constants/QuestConstants";
import { RecipeDiscoverySource } from "../../src/constants/CookingConstants";
import {
	CollectionQuestProgress, StepQuestProgress
} from "../../src/types/QuestProgress";

function recipesQuest(...counts: [found: number, total: number][]): CollectionQuestProgress {
	return {
		questId: QUEST_IDS.COOKING_RECIPES,
		found: counts.reduce((sum, [found]) => sum + found, 0),
		total: counts.reduce((sum, [, total]) => sum + total, 0),
		categories: counts.map(([found, total], index) => ({
			categoryId: QuestConstants.CATEGORIES[QUEST_IDS.COOKING_RECIPES][index],
			found,
			total
		}))
	};
}

function seedsQuest(stepsDone: number): StepQuestProgress {
	return {
		questId: QUEST_IDS.SEEDS,
		stepsDone
	};
}

describe("QuestProgressUtils", () => {
	it("tells the collection quests from the step quests", () => {
		expect(QuestProgressUtils.isCollectionQuestId(QUEST_IDS.COOKING_RECIPES)).toBe(true);
		expect(QuestProgressUtils.isCollectionQuestId(QUEST_IDS.SEEDS)).toBe(false);
		expect(QuestProgressUtils.isStepQuest(seedsQuest(1))).toBe(true);
		expect(QuestProgressUtils.isStepQuest(recipesQuest([1, 2]))).toBe(false);
	});

	it("lists every source of recipes but the recipes known from the start, in the order of the quest", () => {
		expect(COOKING_RECIPES_QUEST_SOURCES).toEqual([
			RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE,
			RecipeDiscoverySource.CAMPAIGN_MILESTONE,
			RecipeDiscoverySource.COOKING_LEVEL,
			RecipeDiscoverySource.WITCH,
			RecipeDiscoverySource.FARMER,
			RecipeDiscoverySource.GASPARD_JO,
			RecipeDiscoverySource.ISLAND_BOSS
		]);
	});

	it("completes a category once every item it holds is found", () => {
		expect(QuestProgressUtils.isCategoryCompleted(recipesQuest([4, 5]).categories[0])).toBe(false);
		expect(QuestProgressUtils.isCategoryCompleted(recipesQuest([5, 5]).categories[0])).toBe(true);
	});

	it("obtains a step quest with its first step", () => {
		expect(QuestProgressUtils.isObtained(seedsQuest(0))).toBe(false);
		expect(QuestProgressUtils.isObtained(seedsQuest(1))).toBe(true);
	});

	it("obtains a collection quest with its first item, whatever its category", () => {
		expect(QuestProgressUtils.isObtained(recipesQuest([0, 10], [0, 5]))).toBe(false);
		expect(QuestProgressUtils.isObtained(recipesQuest([0, 10], [1, 5]))).toBe(true);
	});

	it("completes a step quest with its last step", () => {
		const stepCount = QuestConstants.STEPS[QUEST_IDS.SEEDS].length;
		expect(QuestProgressUtils.getStepCount(seedsQuest(0))).toBe(stepCount);
		expect(QuestProgressUtils.isCompleted(seedsQuest(stepCount - 1))).toBe(false);
		expect(QuestProgressUtils.isCompleted(seedsQuest(stepCount))).toBe(true);
	});

	it("completes a collection quest only once every category is completed", () => {
		expect(QuestProgressUtils.isCompleted(recipesQuest([10, 10], [4, 5]))).toBe(false);
		expect(QuestProgressUtils.isCompleted(recipesQuest([10, 10], [5, 5]))).toBe(true);
	});

	it("sorts the quests from the closest to its completion, without changing the given list", () => {
		const almostDone = seedsQuest(9);
		const started = seedsQuest(1);
		const half = recipesQuest([1, 2]);
		const quests = [started, half, almostDone];
		expect(QuestProgressUtils.sortByCompletion(quests)).toEqual([almostDone, half, started]);
		expect(quests).toEqual([started, half, almostDone]);
	});
});
