import Player from "../database/game/models/Player";
import {
	COOKING_RECIPES_QUEST_SOURCES, CookingRecipesQuestSource, QUEST_IDS
} from "../../../../Lib/src/constants/QuestConstants";
import {
	CollectionQuestProgress, QuestCategoryProgress
} from "../../../../Lib/src/types/QuestProgress";
import {
	FARMER_RECIPE_COSTS, GASPARD_JO_RECIPE_COSTS, getMinCookingLevelForRecipeLevel, RecipeDiscoverySource
} from "../../../../Lib/src/constants/CookingConstants";
import {
	ProgressionRecipeSource, RecipeDiscoveryService
} from "../cooking/RecipeDiscoveryService";
import { CookingRecipe } from "../../../../Lib/src/types/CookingRecipe";
import { RecipeDisplayInfo } from "../../../../Lib/src/types/CookingTypes";
import PlayerCookingRecipe from "../database/game/models/PlayerCookingRecipe";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { Campaign } from "../missions/Campaign";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	notifyCollectionQuestProgress, QuestCategoryCounts
} from "./CollectionQuests";

/**
 * State of a player deciding which recipes they know and when each source teaches its next one
 */
export type RecipeSourcesState = {
	discoveredRecipeIds: ReadonlySet<string>;
	playerLevel: number;
	campaignMissionsCompleted: number;
	cookingLevel: number;
};

/**
 * Value to reach to learn the next recipe of a source, undefined when it does not depend on a value
 */
type NextRequirementComputer = (nextRecipe: CookingRecipe, found: number, state: RecipeSourcesState) => number | undefined;

/**
 * The progression sources grant a recipe when the progression moves past its milestone: a milestone already passed
 * without its recipe (a player who progressed before the recipe existed) is only caught up on at the next progression
 */
function atLeastNextProgression(requirement: number | null | undefined, progress: number): number | undefined {
	return requirement === null || requirement === undefined ? undefined : Math.max(requirement, progress + 1);
}

function getMilestoneOfRecipe(source: ProgressionRecipeSource, recipe: CookingRecipe): number | undefined {
	return RecipeDiscoveryService.getProgressionUnlocks(source)
		.find(unlock => unlock.recipe.id === recipe.id)?.requiredProgress;
}

const NEXT_REQUIREMENT_COMPUTERS: Record<CookingRecipesQuestSource, NextRequirementComputer> = {
	[RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE]: (nextRecipe, _found, state) =>
		atLeastNextProgression(getMilestoneOfRecipe(RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE, nextRecipe), state.playerLevel),
	[RecipeDiscoverySource.CAMPAIGN_MILESTONE]: (nextRecipe, _found, state) =>
		atLeastNextProgression(getMilestoneOfRecipe(RecipeDiscoverySource.CAMPAIGN_MILESTONE, nextRecipe), state.campaignMissionsCompleted),
	[RecipeDiscoverySource.COOKING_LEVEL]: (nextRecipe, _found, state) =>
		atLeastNextProgression(getMinCookingLevelForRecipeLevel(nextRecipe.level), state.cookingLevel),
	[RecipeDiscoverySource.WITCH]: () => undefined,
	[RecipeDiscoverySource.FARMER]: (_nextRecipe, found) => RecipeDiscoveryService.getRecipeCost(FARMER_RECIPE_COSTS, found),
	[RecipeDiscoverySource.GASPARD_JO]: (_nextRecipe, found) => RecipeDiscoveryService.getRecipeCost(GASPARD_JO_RECIPE_COSTS, found),
	[RecipeDiscoverySource.ISLAND_BOSS]: () => undefined
};

function computeSourceProgress(source: CookingRecipesQuestSource, state: RecipeSourcesState): QuestCategoryProgress {
	const recipes = RecipeDiscoveryService.getSourceRecipes(source);
	const found = recipes.filter(recipe => state.discoveredRecipeIds.has(recipe.id)).length;
	const nextRecipe = recipes.find(recipe => !state.discoveredRecipeIds.has(recipe.id));
	const nextRequirement = nextRecipe ? NEXT_REQUIREMENT_COMPUTERS[source](nextRecipe, found, state) : undefined;
	return {
		categoryId: source,
		found,
		total: recipes.length,
		...nextRequirement === undefined ? {} : { nextRequirement }
	};
}

/**
 * Recipes found by the player in each source of recipes, and what it takes to learn the next one
 */
export function computeRecipeSourcesProgress(state: RecipeSourcesState): QuestCategoryProgress[] {
	return COOKING_RECIPES_QUEST_SOURCES.map(source => computeSourceProgress(source, state));
}

/**
 * Progress of a player in the cooking recipes quest. The recipes known from the start are not part of it
 */
export async function computeCookingRecipesQuestProgress(player: Player): Promise<CollectionQuestProgress> {
	const discoveredRecipeIds = await PlayerCookingRecipe.getDiscoveredRecipeIds(player);
	const missionsInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
	return {
		questId: QUEST_IDS.COOKING_RECIPES,
		categories: computeRecipeSourcesProgress({
			discoveredRecipeIds: new Set(discoveredRecipeIds),
			playerLevel: player.level,
			campaignMissionsCompleted: Campaign.getAmountOfCampaignCompleted(missionsInfo.getCampaignBlob()),
			cookingLevel: player.cookingLevel
		})
	};
}

/**
 * Number of recipes just learned in each source of the quest
 */
function countBySource(discoveredRecipes: readonly RecipeDisplayInfo[]): QuestCategoryCounts {
	const discoveredRecipeIds = new Set(discoveredRecipes.map(recipe => recipe.recipeId));
	const counts: QuestCategoryCounts = {};
	for (const source of COOKING_RECIPES_QUEST_SOURCES) {
		const count = RecipeDiscoveryService.getSourceRecipes(source)
			.filter(recipe => discoveredRecipeIds.has(recipe.id)).length;
		if (count > 0) {
			counts[source] = count;
		}
	}
	return counts;
}

/**
 * Tell the player how the recipes they just learned made the cooking recipes quest progress.
 * Must be called once the recipes are saved, with the recipes newly learned only
 */
export async function notifyRecipesDiscovered(response: CrowniclesPacket[], player: Player, discoveredRecipes: readonly RecipeDisplayInfo[]): Promise<void> {
	const newlyFound = countBySource(discoveredRecipes);
	if (Object.keys(newlyFound).length === 0) {
		return;
	}
	notifyCollectionQuestProgress({
		response,
		player,
		quest: await computeCookingRecipesQuestProgress(player),
		newlyFound
	});
}
