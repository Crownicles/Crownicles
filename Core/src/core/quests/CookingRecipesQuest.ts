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
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import {
	buildCollectionQuestPackets, QuestCategoryCounts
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
 * The progression sources grant a recipe when the progression moves past its milestone, and the start of the Core catches
 * the players up when the recipes change. A milestone still passed without its recipe (a level set by a test command)
 * is only caught up on at the next progression, which is then the value to reach
 */
function atLeastNextProgression(requirement: number | null, progress: number): number | undefined {
	return requirement === null ? undefined : Math.max(requirement, progress + 1);
}

function getMilestoneOfRecipe(source: ProgressionRecipeSource, recipe: CookingRecipe): number | null {
	return RecipeDiscoveryService.getProgressionUnlocks(source)
		.find(unlock => unlock.recipe.id === recipe.id)?.requiredProgress ?? null;
}

function countKnownRecipes(recipes: readonly CookingRecipe[], knownRecipeIds: ReadonlySet<string>): number {
	return recipes.filter(recipe => knownRecipeIds.has(recipe.id)).length;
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
	const found = countKnownRecipes(recipes, state.discoveredRecipeIds);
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
		const count = countKnownRecipes(RecipeDiscoveryService.getSourceRecipes(source), discoveredRecipeIds);
		if (count > 0) {
			counts[source] = count;
		}
	}
	return counts;
}

/**
 * Notification of the milestone of the cooking recipes quest reached by the recipes just learned, if any.
 * Must be built as soon as the recipes are saved, before the flow can teach another one (a mission completed, a level reached):
 * a recipe learned in between would be taken for an older one, and the milestone it reaches announced twice or never
 */
export async function buildRecipesQuestPackets(player: Player, discoveredRecipes: readonly RecipeDisplayInfo[]): Promise<QuestUpdatedPacket[]> {
	const newlyFound = countBySource(discoveredRecipes);
	if (Object.keys(newlyFound).length === 0) {
		return [];
	}
	return buildCollectionQuestPackets(player, await computeCookingRecipesQuestProgress(player), newlyFound);
}
