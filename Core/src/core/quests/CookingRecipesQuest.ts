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
	buildCollectionQuestPackets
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
 * Progress in the cooking recipes quest of a player in the given state. A recipe taught by several sources shows up
 * in each of them, and counts once in the quest
 */
function computeQuestProgressOfState(state: RecipeSourcesState): CollectionQuestProgress {
	const recipeIds = new Set(COOKING_RECIPES_QUEST_SOURCES
		.flatMap(source => RecipeDiscoveryService.getSourceRecipes(source))
		.map(recipe => recipe.id));
	return {
		questId: QUEST_IDS.COOKING_RECIPES,
		found: [...recipeIds].filter(recipeId => state.discoveredRecipeIds.has(recipeId)).length,
		total: recipeIds.size,
		categories: computeRecipeSourcesProgress(state)
	};
}

async function readRecipeSourcesState(player: Player): Promise<RecipeSourcesState> {
	const discoveredRecipeIds = await PlayerCookingRecipe.getDiscoveredRecipeIds(player);
	const missionsInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
	return {
		discoveredRecipeIds: new Set(discoveredRecipeIds),
		playerLevel: player.level,
		campaignMissionsCompleted: Campaign.getAmountOfCampaignCompleted(missionsInfo.getCampaignBlob()),
		cookingLevel: player.cookingLevel
	};
}

/**
 * Progress of a player in the cooking recipes quest. The recipes known from the start are not part of it
 */
export async function computeCookingRecipesQuestProgress(player: Player): Promise<CollectionQuestProgress> {
	return computeQuestProgressOfState(await readRecipeSourcesState(player));
}

/**
 * Notification of the milestone of the cooking recipes quest reached by the recipes just learned, if any.
 * The milestone is the one between the recipes known before the discovery and the same ones plus the recipes it taught:
 * a discovery can finish a mission or reach a level teaching other recipes, which notify their own milestones
 * @param player
 * @param knownBefore - Recipes the player knew before the discovery
 * @param discoveredRecipes - Recipes the discovery taught
 */
export async function buildRecipesQuestPackets(
	player: Player,
	knownBefore: readonly string[],
	discoveredRecipes: readonly RecipeDisplayInfo[]
): Promise<QuestUpdatedPacket[]> {
	if (discoveredRecipes.length === 0) {
		return [];
	}
	const state = await readRecipeSourcesState(player);
	const progressKnowing = (recipeIds: readonly string[]): CollectionQuestProgress => computeQuestProgressOfState({
		...state,
		discoveredRecipeIds: new Set(recipeIds)
	});
	return buildCollectionQuestPackets(player, computeQuestProgressOfState(state), {
		before: progressKnowing(knownBefore),
		after: progressKnowing([...knownBefore, ...discoveredRecipes.map(recipe => recipe.recipeId)])
	});
}
