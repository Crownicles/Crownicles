import {
	DataTypes, QueryInterface
} from "sequelize";
import { ItemCategory } from "../../../../../../Lib/src/constants/ItemConstants";

const MERGES = [
	{
		oldId: 101, potionId: 100, oldRecipes: ["remedy_stew", "remedy_fiery_broth"], recipeId: "remedy_hot_soup"
	},
	{
		oldId: 103, potionId: 102, oldRecipes: ["remedy_poultice", "remedy_crystal_ointment"], recipeId: "remedy_healing_balm"
	}
];

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	// Two old recipes can each have a dose waiting for the same player.
	await context.changeColumn("player_cooking_recipes", "firstDosePending", {
		type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0
	});
	await context.sequelize.transaction(async transaction => {
		for (const merge of MERGES) {
			const options = {
				transaction,
				replacements: {
					...merge, category: ItemCategory.POTION
				}
			};
			await context.sequelize.query("UPDATE inventory_slots SET itemId = :potionId WHERE itemCategory = :category AND itemId = :oldId", options);
			await context.sequelize.query("UPDATE home_chest_slots SET itemId = :potionId WHERE itemCategory = :category AND itemId = :oldId", options);
			await context.sequelize.query(`
				INSERT INTO player_cooking_recipes (playerId, recipeId, firstDosePending)
				SELECT playerId, :recipeId, SUM(firstDosePending) FROM player_cooking_recipes
				WHERE recipeId IN (:oldRecipes) GROUP BY playerId
				ON DUPLICATE KEY UPDATE firstDosePending = GREATEST(firstDosePending, VALUES(firstDosePending))
			`, options);
			await context.sequelize.query("DELETE FROM player_cooking_recipes WHERE recipeId IN (:oldRecipes)", options);
			await context.sequelize.query(`
				INSERT IGNORE INTO player_cooking_specialties (playerId, recipeId)
				SELECT playerId, :recipeId FROM player_cooking_specialties WHERE recipeId IN (:oldRecipes)
			`, options);
			await context.sequelize.query("DELETE FROM player_cooking_specialties WHERE recipeId IN (:oldRecipes)", options);
			await context.sequelize.query("UPDATE players SET pinnedCookingRecipeId = :recipeId WHERE pinnedCookingRecipeId IN (:oldRecipes)", options);
		}
	});
}

export async function down(): Promise<void> {
	// The original recipes of a merged dose can no longer be distinguished.
}
