import {
	describe, expect, it
} from "vitest";
import { getCollectionQuestUpdate } from "../../../src/core/quests/CollectionQuests";
import {
	COOKING_RECIPES_QUEST_SOURCES, QUEST_IDS, QUEST_UPDATE_KINDS
} from "../../../../Lib/src/constants/QuestConstants";
import { RecipeDiscoverySource } from "../../../../Lib/src/constants/CookingConstants";
import { CollectionQuestProgress } from "../../../../Lib/src/types/QuestProgress";

/**
 * Cooking recipes quest where every source holds 3 recipes, with the given number of recipes found in each source (none by default)
 */
function recipesQuest(found: Partial<Record<RecipeDiscoverySource, number>>, foundElsewhere = 0): CollectionQuestProgress {
	return {
		questId: QUEST_IDS.COOKING_RECIPES,
		categories: COOKING_RECIPES_QUEST_SOURCES.map(categoryId => ({
			categoryId,
			found: found[categoryId] ?? foundElsewhere,
			total: 3
		}))
	};
}

describe("getCollectionQuestUpdate", () => {
	it("obtains the quest with its first item", () => {
		expect(getCollectionQuestUpdate(recipesQuest({ [RecipeDiscoverySource.WITCH]: 1 }), { [RecipeDiscoverySource.WITCH]: 1 })).toEqual({
			update: QUEST_UPDATE_KINDS.OBTAINED,
			completedCategories: []
		});
	});

	it("notifies nothing for an item that completes nothing", () => {
		expect(getCollectionQuestUpdate(recipesQuest({
			[RecipeDiscoverySource.WITCH]: 2,
			[RecipeDiscoverySource.FARMER]: 1
		}), { [RecipeDiscoverySource.WITCH]: 1 })).toBeNull();
	});

	it("announces nothing again when no item was just found", () => {
		expect(getCollectionQuestUpdate(recipesQuest({}), {})).toBeNull();
		expect(getCollectionQuestUpdate(recipesQuest({}, 3), {})).toBeNull();
	});

	it("makes the quest progress with the last item of a category", () => {
		expect(getCollectionQuestUpdate(recipesQuest({
			[RecipeDiscoverySource.WITCH]: 3,
			[RecipeDiscoverySource.FARMER]: 3
		}), { [RecipeDiscoverySource.WITCH]: 1 })).toEqual({
			update: QUEST_UPDATE_KINDS.PROGRESSED,
			completedCategories: [RecipeDiscoverySource.WITCH]
		});
	});

	it("lists every category completed by items found together", () => {
		expect(getCollectionQuestUpdate(recipesQuest({
			[RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE]: 3,
			[RecipeDiscoverySource.COOKING_LEVEL]: 3
		}, 1), {
			[RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE]: 2,
			[RecipeDiscoverySource.COOKING_LEVEL]: 1
		})?.completedCategories).toEqual([RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE, RecipeDiscoverySource.COOKING_LEVEL]);
	});

	it("still obtains the quest when its first items already complete a category", () => {
		expect(getCollectionQuestUpdate(recipesQuest({ [RecipeDiscoverySource.COOKING_LEVEL]: 3 }), { [RecipeDiscoverySource.COOKING_LEVEL]: 3 })).toEqual({
			update: QUEST_UPDATE_KINDS.OBTAINED,
			completedCategories: [RecipeDiscoverySource.COOKING_LEVEL]
		});
	});

	it("completes the quest with its last item", () => {
		expect(getCollectionQuestUpdate(recipesQuest({}, 3), { [RecipeDiscoverySource.ISLAND_BOSS]: 1 })).toEqual({
			update: QUEST_UPDATE_KINDS.COMPLETED,
			completedCategories: [RecipeDiscoverySource.ISLAND_BOSS]
		});
	});
});
