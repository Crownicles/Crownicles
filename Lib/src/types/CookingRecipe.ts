import { PlantId } from "../constants/PlantConstants";
import {
	ItemNature, ItemRarity
} from "../constants/ItemConstants";
import {
	RecipeType, RecipeDiscoverySource, CookingOutputTypeValue
} from "../constants/CookingConstants";
import { PetFood } from "./PetFood";

/** Identifier of a cooking recipe stored in the recipe data set. */
export type CookingRecipeId = string;

export interface CookingRecipeMaterial {
	materialId: number;
	quantity: number;
}

export interface CookingRecipePlant {
	plantId: PlantId;
	quantity: number;
}

export interface PetFoodRecipe {
	type: PetFood;
	quantity: number;
	lovePoints: number;
}

export interface CookingRecipe {
	id: CookingRecipeId;
	level: number;
	recipeType: RecipeType;
	plants: CookingRecipePlant[];
	materials: CookingRecipeMaterial[];
	outputType: CookingOutputTypeValue;
	potionNature?: ItemNature;
	potionRarity?: ItemRarity;

	// The precise potion brewed, instead of one drawn by nature and rarity: several remedies share both
	potionId?: number;
	petFood: PetFoodRecipe | null;
	outputMaterialId?: number;
	outputMaterialQuantity?: number;
	discoveredByDefault: boolean;
	discoverySource?: RecipeDiscoverySource;
	additionalDiscoverySources?: RecipeDiscoverySource[];
}
