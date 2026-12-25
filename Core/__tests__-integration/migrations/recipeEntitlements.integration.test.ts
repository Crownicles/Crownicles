import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type PlayerCookingRecipeType from "../../src/core/database/game/models/PlayerCookingRecipe";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { RecipeEntitlementRules } from "../../src/core/cooking/RecipeEntitlements";

type RecipeEntitlementsModule = typeof import("../../src/core/cooking/RecipeEntitlements");
type SettingModule = typeof import("../../src/core/database/game/models/Setting");

describe("catch-up of the cooking recipes the players are entitled to", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerCookingRecipe: ModelStatic<PlayerCookingRecipeType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let entitlements: RecipeEntitlementsModule;
	let settings: SettingModule["Settings"];
	let rules: RecipeEntitlementRules;

	beforeAll(async () => {
		env = await setupCoreForTests("recipeentitlements");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		PlayerCookingRecipe = models.PlayerCookingRecipe as ModelStatic<PlayerCookingRecipeType>;
		PlayerMissionsInfo = models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		entitlements = loadProductionModule<RecipeEntitlementsModule>("core/cooking/RecipeEntitlements");
		settings = loadProductionModule<SettingModule>("core/database/game/models/Setting").Settings;
		rules = entitlements.getRecipeEntitlementRules();
	});

	afterAll(async () => {
		await env?.teardown();
	});

	async function knownRecipeIds(playerId: number): Promise<string[]> {
		const rows = await PlayerCookingRecipe.findAll({ where: { playerId } });
		return rows.map(row => row.recipeId).sort();
	}

	function unlockedAt(unlocks: RecipeEntitlementRules["playerLevel"], progress: number): string[] {
		return unlocks.filter(unlock => progress >= unlock.requiredProgress).map(unlock => unlock.recipeId);
	}

	it("grants every recipe the progression or the island bosses defeated entitle a player to, once", async () => {
		const levelReached = rules.playerLevel[1].requiredProgress;
		const leveled = await Player.create({
			keycloakId: "entitled-level", level: levelReached
		});
		const beginner = await Player.create({
			keycloakId: "entitled-beginner", level: rules.playerLevel[0].requiredProgress - 1
		});
		const campaignDone = rules.campaign[1].requiredProgress;
		const campaigner = await Player.create({ keycloakId: "entitled-campaign" });
		await PlayerMissionsInfo.create({
			playerId: campaigner.id,
			campaignBlob: "1".repeat(campaignDone) + "0".repeat(10)
		});
		const cookingLevel = rules.cookingLevel[0].requiredProgress;
		const cook = await Player.create({
			keycloakId: "entitled-cook", cookingLevel
		});

		// Defeated two bosses: the first taught a recipe still taught by the bosses, the second one a recipe moved to another source since
		const [firstBossMapId, secondBossMapId] = rules.islandBoss.finalBossMapIds;
		const bossHunter = await Player.create({ keycloakId: "entitled-boss-hunter" });
		await PlayerCookingRecipe.bulkCreate([
			{
				playerId: bossHunter.id, recipeId: rules.islandBoss.recipeIds[0], sourceMapId: firstBossMapId
			},
			{
				playerId: bossHunter.id, recipeId: "recipe_moved_out_of_the_bosses", sourceMapId: secondBossMapId
			}
		]);

		await entitlements.syncRecipeEntitlements(rules);
		await entitlements.syncRecipeEntitlements(rules);

		expect(await knownRecipeIds(leveled.id)).toEqual(unlockedAt(rules.playerLevel, levelReached).sort());
		expect(await knownRecipeIds(beginner.id)).toEqual([]);
		expect(await knownRecipeIds(campaigner.id)).toEqual(unlockedAt(rules.campaign, campaignDone).sort());
		expect(await knownRecipeIds(cook.id)).toEqual(unlockedAt(rules.cookingLevel, cookingLevel).sort());
		expect(await knownRecipeIds(bossHunter.id))
			.toEqual([rules.islandBoss.recipeIds[0], rules.islandBoss.recipeIds[1], "recipe_moved_out_of_the_bosses"].sort());
	});

	it("only catches the players up again once the rules changed", async () => {
		const player = await Player.create({
			keycloakId: "entitled-after-change", level: rules.playerLevel[0].requiredProgress
		});
		const expected = unlockedAt(rules.playerLevel, rules.playerLevel[0].requiredProgress);

		await entitlements.syncRecipeEntitlementsIfRulesChanged();
		expect(await knownRecipeIds(player.id)).toEqual(expected);

		await PlayerCookingRecipe.destroy({ where: { playerId: player.id } });
		await entitlements.syncRecipeEntitlementsIfRulesChanged();
		expect(await knownRecipeIds(player.id)).toEqual([]);

		await settings.COOKING_RECIPE_ENTITLEMENT_RULES.setValue("rules of a previous version");
		await entitlements.syncRecipeEntitlementsIfRulesChanged();
		expect(await knownRecipeIds(player.id)).toEqual(expected);
	});
});
