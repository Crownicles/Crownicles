import { QueryInterface } from "sequelize";
import { RecipeDiscoveryService } from "../../../cooking/RecipeDiscoveryService";
import { getMinCookingLevelForRecipeLevel } from "../../../../../../Lib/src/constants/CookingConstants";

/**
 * The cooked remedies are learned with the cooking level, until their recipes move to the next island. Cooking level
 * recipes are only granted on a cooking level up: a player whose grade already unlocks a remedy would wait for the next
 * one. Grant every cooking level recipe the grade of each player unlocks.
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
