import { QueryInterface } from "sequelize";
import { RecipeDiscoveryService } from "../../../cooking/RecipeDiscoveryService";
import { getMinCookingLevelForRecipeLevel } from "../../../../../../Lib/src/constants/CookingConstants";

/**
 * Cooking level recipes are only granted on a cooking level up. Grant existing players their grade's recipes.
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	for (const recipe of RecipeDiscoveryService.getCookingLevelRecipes()) {
		const requiredCookingLevel = getMinCookingLevelForRecipeLevel(recipe.level);
		if (requiredCookingLevel === null) {
			continue;
		}
		await context.sequelize.query(`
			INSERT IGNORE INTO player_cooking_recipes (playerId, recipeId, sourceMapId)
			SELECT p.id, :recipeId, NULL
			FROM players p
			WHERE p.cookingLevel >= :requiredCookingLevel
		`, {
			replacements: {
				recipeId: recipe.id,
				requiredCookingLevel
			}
		});
	}
}

export async function down(): Promise<void> {
	// No rollback: revoking learned recipes would be worse than keeping them
}
