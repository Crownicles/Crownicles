import {
	DataTypes, QueryInterface
} from "sequelize";
import { CookingRecipeDataController } from "../../../../data/CookingRecipeData";

export async function up({ context }: { context: QueryInterface }): Promise<void> {
	await context.addColumn("player_cooking_recipes", "firstDosePending", {
		type: DataTypes.BOOLEAN,
		allowNull: false,
		defaultValue: false
	});

	// Include existing discoveries and the progression backfill, but not the default herbal tea.
	const recipeIds = CookingRecipeDataController.instance.getAll()
		.filter(recipe => CookingRecipeDataController.instance.getFirstDose(recipe.id))
		.map(recipe => recipe.id);
	await context.sequelize.query("UPDATE player_cooking_recipes SET firstDosePending = TRUE WHERE recipeId IN (:recipeIds)", {
		replacements: { recipeIds }
	});
}

export async function down({ context }: { context: QueryInterface }): Promise<void> {
	await context.removeColumn("player_cooking_recipes", "firstDosePending");
}
