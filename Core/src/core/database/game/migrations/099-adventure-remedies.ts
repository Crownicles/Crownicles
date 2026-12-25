import { QueryInterface } from "sequelize";
import { up as grantProgressionRecipes } from "./068-backfill-progression-cooking-recipes";
import { up as grantCookingRecipes } from "./095-backfill-cooking-level-recipes";

export async function up(params: { context: QueryInterface }): Promise<void> {
	// Reuse the same milestones as new players, without revoking discoveries made before the swap.
	await grantProgressionRecipes(params);
	await grantCookingRecipes(params);
}

export async function down(): Promise<void> {
	// Learned recipes cannot be distinguished from later discoveries.
}
