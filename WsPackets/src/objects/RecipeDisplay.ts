export type RecipeDisplay = {
	recipeId: string;
	level: number;
	recipeType: string;

	/** The recipe came with a first dose of its remedy. */
	firstDose?: boolean;
};
