import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	buildRecipesQuestPackets, computeRecipeSourcesProgress, RecipeSourcesState
} from "../../../src/core/quests/CookingRecipesQuest";
import { RecipeDiscoveryService } from "../../../src/core/cooking/RecipeDiscoveryService";
import {
	CAMPAIGN_RECIPE_MILESTONES, FARMER_RECIPE_COSTS, GASPARD_JO_RECIPE_COSTS, getMinCookingLevelForRecipeLevel, PLAYER_LEVEL_RECIPE_MILESTONES,
	RecipeDiscoverySource
} from "../../../../Lib/src/constants/CookingConstants";
import {
	COOKING_RECIPES_QUEST_SOURCES, QUEST_IDS, QUEST_UPDATE_KINDS
} from "../../../../Lib/src/constants/QuestConstants";
import { CookingRecipeDataController } from "../../../src/data/CookingRecipeData";
import { QuestCategoryProgress } from "../../../../Lib/src/types/QuestProgress";
import PlayerCookingRecipe from "../../../src/core/database/game/models/PlayerCookingRecipe";
import { PlayerMissionsInfos } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { RecipeDisplayInfo } from "../../../../Lib/src/types/CookingTypes";
import { MapCache } from "../../../src/core/maps/MapCache";

const NEW_PLAYER: RecipeSourcesState = {
	discoveredRecipeIds: new Set(),
	playerLevel: 1,
	campaignMissionsCompleted: 0,
	cookingLevel: 1
};

function idsOf(source: RecipeDiscoverySource, count: number): string[] {
	return RecipeDiscoveryService.getSourceRecipes(source)
		.slice(0, count)
		.map(recipe => recipe.id);
}

/**
 * A recipe the player knows from the start, outside of every source of the quest
 */
const DEFAULT_RECIPE_ID = CookingRecipeDataController.instance.getAll()
	.filter(recipe => recipe.discoveredByDefault)
	.map(recipe => recipe.id)[0];

function sourceProgress(state: RecipeSourcesState, source: RecipeDiscoverySource): QuestCategoryProgress | undefined {
	return computeRecipeSourcesProgress(state).find(category => category.categoryId === source);
}

describe("computeRecipeSourcesProgress", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("holds every recipe a player has to discover in each source teaching it", () => {
		const progress = computeRecipeSourcesProgress(NEW_PLAYER);
		const recipesToDiscover = CookingRecipeDataController.instance.getAll()
			.filter(recipe => !recipe.discoveredByDefault);

		expect(progress.map(category => category.categoryId)).toEqual([...COOKING_RECIPES_QUEST_SOURCES]);
		const sourceCount = recipesToDiscover.reduce((sum, recipe) => sum + 1 + (recipe.additionalDiscoverySources?.length ?? 0), 0);
		expect(progress.reduce((sum, category) => sum + category.total, 0)).toBe(sourceCount);
		expect(progress.every(category => category.found === 0)).toBe(true);
	});

	it("gives the first milestone, cooking level and price of each source to a new player", () => {
		const firstCookingLevelRecipe = RecipeDiscoveryService.getCookingLevelRecipes()[0];
		expect(computeRecipeSourcesProgress(NEW_PLAYER).map(category => category.nextRequirement)).toEqual([
			PLAYER_LEVEL_RECIPE_MILESTONES[0],
			CAMPAIGN_RECIPE_MILESTONES[0],
			getMinCookingLevelForRecipeLevel(firstCookingLevelRecipe.level),
			undefined,
			FARMER_RECIPE_COSTS[0],
			GASPARD_JO_RECIPE_COSTS[0],
			undefined
		]);
	});

	it("gives the milestone of the first recipe not learned yet", () => {
		expect(sourceProgress({
			...NEW_PLAYER,
			playerLevel: 35,
			discoveredRecipeIds: new Set(idsOf(RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE, 3))
		}, RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE)).toEqual({
			categoryId: RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE,
			found: 3,
			total: PLAYER_LEVEL_RECIPE_MILESTONES.length,
			nextRequirement: PLAYER_LEVEL_RECIPE_MILESTONES[3]
		});
	});

	it("expects the next progression for a milestone passed without its recipe, since recipes are only granted when the progression moves", () => {
		expect(sourceProgress({
			...NEW_PLAYER,
			campaignMissionsCompleted: CAMPAIGN_RECIPE_MILESTONES[1] + 4
		}, RecipeDiscoverySource.CAMPAIGN_MILESTONE)?.nextRequirement).toBe(CAMPAIGN_RECIPE_MILESTONES[1] + 5);
		expect(sourceProgress({
			...NEW_PLAYER,
			cookingLevel: 90
		}, RecipeDiscoverySource.COOKING_LEVEL)?.nextRequirement).toBe(91);
	});

	it("raises the price of the merchants with each recipe bought from them", () => {
		expect(sourceProgress({
			...NEW_PLAYER,
			discoveredRecipeIds: new Set(idsOf(RecipeDiscoverySource.FARMER, 3))
		}, RecipeDiscoverySource.FARMER)?.nextRequirement).toBe(FARMER_RECIPE_COSTS[3]);
		expect(sourceProgress({
			...NEW_PLAYER,
			discoveredRecipeIds: new Set(idsOf(RecipeDiscoverySource.GASPARD_JO, 5))
		}, RecipeDiscoverySource.GASPARD_JO)?.nextRequirement).toBe(GASPARD_JO_RECIPE_COSTS[5]);
	});

	it("asks for nothing more once every recipe of a source is learned", () => {
		const witchRecipes = RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.WITCH);
		const farmerRecipes = RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.FARMER);
		const state = {
			...NEW_PLAYER,
			discoveredRecipeIds: new Set([...witchRecipes, ...farmerRecipes].map(recipe => recipe.id))
		};

		expect(sourceProgress(state, RecipeDiscoverySource.WITCH)).toEqual({
			categoryId: RecipeDiscoverySource.WITCH,
			found: witchRecipes.length,
			total: witchRecipes.length
		});
		expect(sourceProgress(state, RecipeDiscoverySource.FARMER)).not.toHaveProperty("nextRequirement");
	});

	it("asks for no value when no cooking grade or milestone unlocks the next recipe", () => {
		const unreachableRecipe = {
			...RecipeDiscoveryService.getCookingLevelRecipes()[0],
			id: "unreachable",
			level: 99
		};
		vi.spyOn(RecipeDiscoveryService, "getSourceRecipes").mockReturnValue([unreachableRecipe]);
		vi.spyOn(RecipeDiscoveryService, "getProgressionUnlocks").mockReturnValue([]);

		expect(computeRecipeSourcesProgress(NEW_PLAYER).slice(0, 3)).toEqual([
			RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE,
			RecipeDiscoverySource.CAMPAIGN_MILESTONE,
			RecipeDiscoverySource.COOKING_LEVEL
		].map(categoryId => ({
			categoryId,
			found: 0,
			total: 1
		})));
	});

	it("follows the recipe data: a recipe added or moved to another source changes the totals with nothing else to update", () => {
		const recipes = CookingRecipeDataController.instance.getAll();
		const movedRecipe = RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.FARMER)[0];
		const totalOf = (source: RecipeDiscoverySource): number | undefined => sourceProgress(NEW_PLAYER, source)?.total;
		const farmerTotal = totalOf(RecipeDiscoverySource.FARMER) ?? 0;
		const gaspardTotal = totalOf(RecipeDiscoverySource.GASPARD_JO) ?? 0;
		const witchTotal = totalOf(RecipeDiscoverySource.WITCH) ?? 0;
		const withSource = (recipe: typeof movedRecipe, discoverySource: RecipeDiscoverySource, id = recipe.id): typeof movedRecipe =>
			Object.assign(Object.create(Object.getPrototypeOf(recipe)), recipe, {
				id, discoverySource
			});
		vi.spyOn(CookingRecipeDataController.instance, "getAll").mockReturnValue([
			...recipes.map(recipe => (recipe.id === movedRecipe.id ? withSource(recipe, RecipeDiscoverySource.GASPARD_JO) : recipe)),
			withSource(movedRecipe, RecipeDiscoverySource.WITCH, "added_recipe")
		]);

		expect(totalOf(RecipeDiscoverySource.FARMER)).toBe(farmerTotal - 1);
		expect(totalOf(RecipeDiscoverySource.GASPARD_JO)).toBe(gaspardTotal + 1);
		expect(totalOf(RecipeDiscoverySource.WITCH)).toBe(witchTotal + 1);
	});

	it("ignores the recipes known from the start", () => {
		expect(computeRecipeSourcesProgress({
			...NEW_PLAYER,
			discoveredRecipeIds: new Set([DEFAULT_RECIPE_ID])
		})).toEqual(computeRecipeSourcesProgress(NEW_PLAYER));
	});
});

describe("recipe data the quest relies on", () => {
	const recipesToDiscover = CookingRecipeDataController.instance.getAll()
		.filter(recipe => !recipe.discoveredByDefault);

	it("puts every recipe to discover in a source of the quest", () => {
		expect(recipesToDiscover.filter(recipe => !COOKING_RECIPES_QUEST_SOURCES.some(source => source === recipe.discoverySource)))
			.toEqual([]);
	});

	it("can unlock every cooking level recipe with a cooking grade", () => {
		expect(RecipeDiscoveryService.getCookingLevelRecipes().filter(recipe => getMinCookingLevelForRecipeLevel(recipe.level) === null))
			.toEqual([]);
	});

	it("has a final island boss to teach each island boss recipe", () => {
		expect(RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.ISLAND_BOSS).length)
			.toBeLessThanOrEqual(MapCache.computeFinalPveBossMapIds().length);
	});
});

describe("buildRecipesQuestPackets", () => {
	const player = {
		id: 1,
		keycloakId: "keycloak",
		level: 1,
		cookingLevel: 1
	} as never;

	function displayInfo(recipeIds: string[]): RecipeDisplayInfo[] {
		return CookingRecipeDataController.instance.getAll()
			.filter(recipe => recipeIds.includes(recipe.id))
			.map(recipe => RecipeDiscoveryService.toDisplayInfo(recipe));
	}

	async function notify(knownRecipeIds: string[], learnedRecipeIds: string[]): Promise<QuestUpdatedPacket[]> {
		vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([...knownRecipeIds, ...learnedRecipeIds]);
		return await buildRecipesQuestPackets(player, knownRecipeIds, displayInfo(learnedRecipeIds));
	}

	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(PlayerMissionsInfos, "getOfPlayer").mockResolvedValue({ getCampaignBlob: () => "0" } as never);
	});

	it("gives the quest with the first recipe learned", async () => {
		const response = await notify([], idsOf(RecipeDiscoverySource.WITCH, 1));

		expect(response).toHaveLength(1);
		expect(response[0]).toMatchObject({
			keycloakId: "keycloak",
			update: QUEST_UPDATE_KINDS.OBTAINED,
			quest: { questId: QUEST_IDS.COOKING_RECIPES }
		});
		expect(response[0].completedCategories).toBeUndefined();
	});

	it("stays silent for a recipe that completes nothing", async () => {
		expect(await notify(idsOf(RecipeDiscoverySource.WITCH, 1), idsOf(RecipeDiscoverySource.FARMER, 1))).toEqual([]);
	});

	it("announces the source completed by its last recipe", async () => {
		const farmerRecipeIds = idsOf(RecipeDiscoverySource.FARMER, FARMER_RECIPE_COSTS.length);
		const response = await notify(farmerRecipeIds.slice(0, -1), farmerRecipeIds.slice(-1));

		expect(response[0]).toMatchObject({
			update: QUEST_UPDATE_KINDS.PROGRESSED,
			completedCategories: [RecipeDiscoverySource.FARMER]
		});
	});

	it("completes the quest with the last recipe of the kingdom", async () => {
		const allRecipeIds = [...new Set(COOKING_RECIPES_QUEST_SOURCES.flatMap(source => idsOf(source, Infinity)))];
		const [last] = idsOf(RecipeDiscoverySource.WITCH, 1);
		const response = await notify(allRecipeIds.filter(recipeId => recipeId !== last), [last]);

		expect(response[0]).toMatchObject({
			update: QUEST_UPDATE_KINDS.COMPLETED,
			completedCategories: [RecipeDiscoverySource.WITCH]
		});
	});

	it("reads nothing when no recipe of the quest was learned", async () => {
		const discoveredRecipeIds = vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds");

		expect(await buildRecipesQuestPackets(player, [], [])).toEqual([]);
		expect(discoveredRecipeIds).not.toHaveBeenCalled();
	});

	it("notifies nothing for a recipe outside the quest", async () => {
		expect(await notify([], [DEFAULT_RECIPE_ID])).toEqual([]);
	});

	it("leaves to a discovery made meanwhile the milestones it reaches, and shows the current progress", async () => {
		const [first, second] = idsOf(RecipeDiscoverySource.WITCH, 2);
		vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([first, second]);

		const [packet] = await buildRecipesQuestPackets(player, [], displayInfo([first]));

		expect(packet.update).toBe(QUEST_UPDATE_KINDS.OBTAINED);
		expect(packet.quest).toMatchObject({ found: 2 });
	});

	it("counts once a recipe taught by two sources", async () => {
		const [packet] = await notify([], ["remedy_hot_soup"]);

		expect(packet.quest).toMatchObject({ found: 1 });
	});
});
