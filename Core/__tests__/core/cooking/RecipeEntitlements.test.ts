import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

const sequelize = vi.hoisted(() => ({ query: vi.fn() }));

vi.mock("../../../../Lib/src/database/ModelUtils", () => ({ getModelSequelize: () => sequelize }));

import {
	getMissingIslandBossRecipes, getRecipeEntitlementRules, getRecipeEntitlementRulesSignature, IslandBossRecipeRules,
	syncRecipeEntitlements, syncRecipeEntitlementsIfRulesChanged
} from "../../../src/core/cooking/RecipeEntitlements";
import { RecipeDiscoveryService } from "../../../src/core/cooking/RecipeDiscoveryService";
import { CookingRecipeDataController } from "../../../src/data/CookingRecipeData";
import { MapCache } from "../../../src/core/maps/MapCache";
import { Settings } from "../../../src/core/database/game/models/Setting";
import PlayerCookingRecipe from "../../../src/core/database/game/models/PlayerCookingRecipe";
import {
	getMinCookingLevelForRecipeLevel, RecipeDiscoverySource
} from "../../../../Lib/src/constants/CookingConstants";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

const ISLAND_BOSSES: IslandBossRecipeRules = {
	recipeIds: [
		"boss_1",
		"boss_2",
		"boss_3"
	],
	finalBossMapIds: [
		10,
		20,
		30
	]
};

function islandBossPlayer(bossesDefeated: number, knownRecipeIds: string[] = []): {
	playerId: number; bossesDefeated: number; knownRecipeIds: ReadonlySet<string>;
} {
	return {
		playerId: 1,
		bossesDefeated,
		knownRecipeIds: new Set(knownRecipeIds)
	};
}

describe("getRecipeEntitlementRules", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("reads the milestones, the cooking grades and the island bosses the game applies", () => {
		const rules = getRecipeEntitlementRules();

		expect(rules.playerLevel).toEqual(RecipeDiscoveryService.getProgressionUnlocks(RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE)
			.map(unlock => ({
				recipeId: unlock.recipe.id,
				requiredProgress: unlock.requiredProgress
			})));
		expect(rules.campaign.map(unlock => unlock.requiredProgress))
			.toEqual(RecipeDiscoveryService.getProgressionUnlocks(RecipeDiscoverySource.CAMPAIGN_MILESTONE).map(unlock => unlock.requiredProgress));
		expect(rules.cookingLevel).toEqual(RecipeDiscoveryService.getCookingLevelRecipes().map(recipe => ({
			recipeId: recipe.id,
			requiredProgress: getMinCookingLevelForRecipeLevel(recipe.level)
		})));
		expect(rules.islandBoss).toEqual({
			recipeIds: RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.ISLAND_BOSS).map(recipe => recipe.id),
			finalBossMapIds: MapCache.computeFinalPveBossMapIds().sort((a, b) => a - b)
		});
	});

	it("lists the final bosses in ascending order, so that the signature does not depend on the order the maps are read in", () => {
		vi.spyOn(MapCache, "computeFinalPveBossMapIds").mockReturnValue([
			30,
			10,
			20
		]);

		expect(getRecipeEntitlementRules().islandBoss.finalBossMapIds).toEqual([
			10,
			20,
			30
		]);
	});

	it("leaves out a cooking level recipe no cooking grade unlocks", () => {
		const [recipe] = RecipeDiscoveryService.getCookingLevelRecipes();
		vi.spyOn(RecipeDiscoveryService, "getCookingLevelRecipes").mockReturnValue([
			Object.assign(Object.create(Object.getPrototypeOf(recipe)), recipe, { level: 99 })
		]);

		expect(getRecipeEntitlementRules().cookingLevel).toEqual([]);
	});

	it("keeps the same signature while the recipes do not change", () => {
		expect(getRecipeEntitlementRulesSignature(getRecipeEntitlementRules()))
			.toBe(getRecipeEntitlementRulesSignature(getRecipeEntitlementRules()));
	});

	it.each([
		RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE,
		RecipeDiscoverySource.COOKING_LEVEL,
		RecipeDiscoverySource.ISLAND_BOSS
	])("changes its signature when a merchant recipe is moved to %s", source => {
		const signature = getRecipeEntitlementRulesSignature(getRecipeEntitlementRules());
		const recipes = CookingRecipeDataController.instance.getAll();
		const movedRecipe = RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.FARMER)[0];
		vi.spyOn(CookingRecipeDataController.instance, "getAll").mockReturnValue(recipes.map(recipe => (recipe.id === movedRecipe.id
			? Object.assign(Object.create(Object.getPrototypeOf(recipe)), recipe, { discoverySource: source })
			: recipe)));

		expect(getRecipeEntitlementRulesSignature(getRecipeEntitlementRules())).not.toBe(signature);
	});
});

describe("getMissingIslandBossRecipes", () => {
	it("grants nothing to a player who defeated no final boss", () => {
		expect(getMissingIslandBossRecipes(ISLAND_BOSSES, [islandBossPlayer(0)])).toEqual([]);
	});

	it("grants the first recipes the player does not know, one per boss defeated", () => {
		expect(getMissingIslandBossRecipes(ISLAND_BOSSES, [islandBossPlayer(2, ["boss_1"])])).toEqual([
			{
				playerId: 1,
				recipeId: "boss_2"
			}
		]);
	});

	it("replaces a recipe moved out of the island bosses, the boss that taught it staying defeated", () => {
		expect(getMissingIslandBossRecipes(ISLAND_BOSSES, [islandBossPlayer(1)])).toEqual([
			{
				playerId: 1,
				recipeId: "boss_1"
			}
		]);
	});

	it("grants no more recipes than the bosses teach", () => {
		expect(getMissingIslandBossRecipes(ISLAND_BOSSES, [islandBossPlayer(5, ["boss_2"])]).map(grant => grant.recipeId))
			.toEqual(["boss_1", "boss_3"]);
	});

	it("grants nothing to a player knowing more recipes of the bosses than the bosses they defeated", () => {
		expect(getMissingIslandBossRecipes(ISLAND_BOSSES, [islandBossPlayer(1, ["boss_2", "boss_3"])])).toEqual([]);
	});
});

describe("syncRecipeEntitlementsIfRulesChanged", () => {
	let setValue: ReturnType<typeof vi.spyOn>;
	let bulkCreate: ReturnType<typeof vi.spyOn>;

	function rememberRules(signature: string): void {
		vi.spyOn(Settings.COOKING_RECIPE_ENTITLEMENT_RULES, "getValue").mockResolvedValue(signature);
	}

	beforeEach(() => {
		sequelize.query.mockReset().mockResolvedValue([]);
		setValue = vi.spyOn(Settings.COOKING_RECIPE_ENTITLEMENT_RULES, "setValue").mockResolvedValue();
		bulkCreate = vi.spyOn(PlayerCookingRecipe, "bulkCreate").mockResolvedValue([]);
		vi.spyOn(CrowniclesLogger, "info").mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("does nothing while the rules are the ones the players were caught up on", async () => {
		rememberRules(getRecipeEntitlementRulesSignature(getRecipeEntitlementRules()));

		await syncRecipeEntitlementsIfRulesChanged();

		expect(sequelize.query).not.toHaveBeenCalled();
		expect(setValue).not.toHaveBeenCalled();
	});

	it("grants every recipe of the rules then remembers them", async () => {
		rememberRules("");
		const rules = getRecipeEntitlementRules();

		await syncRecipeEntitlementsIfRulesChanged();

		const grantedRecipeIds = sequelize.query.mock.calls
			.filter(([sql]) => String(sql).includes("INSERT IGNORE"))
			.map(([, options]) => (options as { replacements: { recipeId: string } }).replacements.recipeId);
		expect(grantedRecipeIds).toEqual([...rules.playerLevel, ...rules.campaign, ...rules.cookingLevel].map(unlock => unlock.recipeId));
		expect(bulkCreate).not.toHaveBeenCalled();
		expect(setValue).toHaveBeenCalledWith(getRecipeEntitlementRulesSignature(rules));
		expect(CrowniclesLogger.info).toHaveBeenCalledWith(expect.stringContaining("caught up"));
	});

	it("grants the recipes of the island bosses the players are missing", async () => {
		rememberRules("");
		const bossRecipeIds = getRecipeEntitlementRules().islandBoss.recipeIds;
		sequelize.query.mockImplementation((sql: string) => Promise.resolve(sql.includes("COUNT(DISTINCT sourceMapId)")
			? [{ playerId: 7, bossesDefeated: BigInt(2) }]
			: sql.includes("SELECT playerId, recipeId") ? [{ playerId: 7, recipeId: bossRecipeIds[0] }] : []));

		await syncRecipeEntitlementsIfRulesChanged();

		const rules = getRecipeEntitlementRules();
		expect(sequelize.query).toHaveBeenCalledWith(expect.stringContaining("COUNT(DISTINCT sourceMapId)"), expect.objectContaining({
			replacements: { finalBossMapIds: rules.islandBoss.finalBossMapIds }
		}));
		expect(sequelize.query).toHaveBeenCalledWith(expect.stringContaining("SELECT playerId, recipeId"), expect.objectContaining({
			replacements: { recipeIds: rules.islandBoss.recipeIds }
		}));

		expect(bulkCreate).toHaveBeenCalledWith([
			{
				playerId: 7,
				recipeId: bossRecipeIds[1],
				sourceMapId: null,
				firstDosePending: 0
			}
		], { ignoreDuplicates: true });
	});

	it("owes the first dose of a remedy it grants, and none for another recipe", async () => {
		await syncRecipeEntitlements({
			playerLevel: [
				{
					recipeId: "remedy_healing_balm", requiredProgress: 5
				},
				{
					recipeId: "potion_health_1", requiredProgress: 5
				}
			],
			campaign: [],
			cookingLevel: [],
			islandBoss: {
				recipeIds: [], finalBossMapIds: []
			}
		});

		expect(sequelize.query.mock.calls.map(call => (call[1] as { replacements: { firstDosePending: number } }).replacements.firstDosePending))
			.toEqual([1, 0]);
	});

	it.each([
		{
			recipeIds: [],
			finalBossMapIds: [10]
		},
		{
			recipeIds: ["boss_1"],
			finalBossMapIds: []
		}
	])("reads no island boss progress without recipe or boss to teach it ($recipeIds, $finalBossMapIds)", async islandBoss => {
		await syncRecipeEntitlements({
			playerLevel: [],
			campaign: [],
			cookingLevel: [],
			islandBoss
		});

		expect(sequelize.query).not.toHaveBeenCalled();
	});

	it("does not remember the rules when the catch-up fails, so that the next start tries again", async () => {
		rememberRules("");
		sequelize.query.mockRejectedValueOnce(new Error("database unavailable"));

		await expect(syncRecipeEntitlementsIfRulesChanged()).rejects.toThrow("database unavailable");

		expect(setValue).not.toHaveBeenCalled();
	});
});
