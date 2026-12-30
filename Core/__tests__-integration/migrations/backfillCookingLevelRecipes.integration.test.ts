import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type {
	ModelStatic, QueryInterface
} from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type PlayerCookingRecipeType from "../../src/core/database/game/models/PlayerCookingRecipe";
import type { CookingRecipe } from "../../../Lib/src/types/CookingRecipe";
import { getMinCookingLevelForRecipeLevel } from "../../../Lib/src/constants/CookingConstants";

type RecipeDiscoveryServiceModule = typeof import("../../src/core/cooking/RecipeDiscoveryService");
type MigrationModule = typeof import("../../src/core/database/game/migrations/095-backfill-cooking-level-recipes");

describe("migration 095: grant the cooking level recipes, remedies included, the grade of each player unlocks", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerCookingRecipe: ModelStatic<PlayerCookingRecipeType>;
	let migration: MigrationModule;
	let cookingLevelRecipes: CookingRecipe[];

	beforeAll(async () => {
		env = await setupCoreForTests("backfillcookingrecipes");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		PlayerCookingRecipe = models.PlayerCookingRecipe as ModelStatic<PlayerCookingRecipeType>;
		migration = loadProductionModule<MigrationModule>("core/database/game/migrations/095-backfill-cooking-level-recipes");
		cookingLevelRecipes = loadProductionModule<RecipeDiscoveryServiceModule>("core/cooking/RecipeDiscoveryService")
			.RecipeDiscoveryService.getCookingLevelRecipes();
	});

	afterAll(async () => {
		await env?.teardown();
	});

	async function knownRecipeIds(playerId: number): Promise<string[]> {
		const rows = await PlayerCookingRecipe.findAll({ where: { playerId } });
		return rows.map(row => row.recipeId).sort();
	}

	function recipeIdsUnlockedAt(cookingLevel: number): string[] {
		return cookingLevelRecipes
			.filter(recipe => cookingLevel >= (getMinCookingLevelForRecipeLevel(recipe.level) ?? Infinity))
			.map(recipe => recipe.id)
			.sort();
	}

	it("teaches each player the recipes of its grade only, and keeps the recipes it already knew", async () => {
		const beginner = await Player.create({
			keycloakId: "backfill-beginner", cookingLevel: 0
		});
		const roaster = await Player.create({
			keycloakId: "backfill-roaster", cookingLevel: 31
		});
		const master = await Player.create({
			keycloakId: "backfill-master", cookingLevel: 100
		});
		await PlayerCookingRecipe.create({
			playerId: roaster.id, recipeId: "remedy_moon_infusion"
		});

		await migration.up({ context: env.crownicles.gameDatabase.sequelize.getQueryInterface() as QueryInterface });

		expect(await knownRecipeIds(beginner.id)).toEqual([]);
		expect(await knownRecipeIds(roaster.id)).toEqual(recipeIdsUnlockedAt(31));
		expect(await knownRecipeIds(roaster.id)).toEqual(expect.arrayContaining(["remedy_moon_infusion", "potion_speed_5", "potion_defense_5"]));
		expect(await knownRecipeIds(master.id)).toEqual(recipeIdsUnlockedAt(100));
		expect(await knownRecipeIds(master.id)).not.toContain("remedy_healing_balm");
	});

	it("backfills adventure milestones exactly once and preserves earlier discoveries", async () => {
		const early = loadProductionModule<MigrationModule>("core/database/game/migrations/099-adventure-remedies");
		const context = env.crownicles.gameDatabase.sequelize.getQueryInterface();
		const novice = await Player.create({ keycloakId: "early-novice", level: 9, cookingLevel: 10 });
		const cook = await Player.create({ keycloakId: "early-cook", level: 10, cookingLevel: 11 });
		const missions = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo;
		await missions.create({ playerId: novice.id, campaignBlob: "1".repeat(14) });
		await missions.create({ playerId: cook.id, campaignBlob: "1".repeat(15) });
		await PlayerCookingRecipe.create({ playerId: novice.id, recipeId: "potion_defense_5" });
		await early.up({ context });
		await early.up({ context });
		expect(await knownRecipeIds(novice.id)).toEqual(["potion_defense_5"]);
		expect(await knownRecipeIds(cook.id)).toEqual(["remedy_healing_balm", "remedy_moon_infusion"]);

		const doses = loadProductionModule<MigrationModule>("core/database/game/migrations/100-remedy-first-doses");
		await doses.down({ context });
		await doses.up({ context });
		const { PlayerCookingRecipe: recipes } = loadProductionModule<typeof import("../../src/core/database/game/models/PlayerCookingRecipe")>("core/database/game/models/PlayerCookingRecipe");
		expect(await recipes.pendingDoseCount(novice.id)).toBe(0);
		expect(await recipes.pendingDoseCount(cook.id)).toBe(2);
		await recipes.collectFirstDoses(cook.id);
		await early.up({ context });
		expect(await recipes.pendingDoseCount(cook.id)).toBe(0);
	});

	it("consolidates old unlocks, pins, specialties, stored remedies and undelivered doses without replaying grants", async () => {
		const db = env.crownicles.gameDatabase.sequelize;
		const context = db.getQueryInterface();
		const migration = loadProductionModule<MigrationModule>("core/database/game/migrations/101-consolidate-remedies");
		const player = await Player.create({ keycloakId: "legacy-cook", pinnedCookingRecipeId: "remedy_poultice" });
		const playerId = player.id;
		const home = await db.models.Home.create({ ownerId: playerId, cityId: "ville_forte", level: 4 });
		await db.models.InventorySlot.create({ playerId, slot: -1, itemCategory: 2, itemId: 101 });
		await db.models.HomeChestSlot.create({ homeId: home.get("id"), slot: 1, itemCategory: 2, itemId: 103 });
		for (const recipeId of ["remedy_poultice", "remedy_crystal_ointment", "remedy_stew"]) {
			await PlayerCookingRecipe.create({ playerId, recipeId, firstDosePending: recipeId === "remedy_stew" ? 0 : 1 });
			await db.models.PlayerCookingSpecialty.create({ playerId, recipeId });
		}
		await migration.up({ context });
		await migration.up({ context });
		const { PlayerCookingRecipe: recipes } = loadProductionModule<typeof import("../../src/core/database/game/models/PlayerCookingRecipe")>("core/database/game/models/PlayerCookingRecipe");
		expect(await knownRecipeIds(playerId)).toEqual(["remedy_healing_balm", "remedy_hot_soup"]);
		expect((await player.reload()).pinnedCookingRecipeId).toBe("remedy_healing_balm");
		expect(await db.models.PlayerCookingSpecialty.count({ where: { playerId } })).toBe(2);
		expect(await db.models.InventorySlot.count({ where: { playerId, itemId: 100, slot: -1 } })).toBe(1);
		expect(await db.models.HomeChestSlot.count({ where: { homeId: home.get("id"), itemId: 102 } })).toBe(1);
		expect(await recipes.pendingDoseCount(playerId)).toBe(2);
		await recipes.collectFirstDoses(playerId);
		await recipes.collectFirstDoses(playerId);
		expect(await db.models.InventorySlot.count({ where: { playerId, itemId: 102 } })).toBe(2);
		expect(await recipes.pendingDoseCount(playerId)).toBe(0);
	});
});
