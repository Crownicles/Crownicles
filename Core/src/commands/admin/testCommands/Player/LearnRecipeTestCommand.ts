import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { CookingRecipeDataController } from "../../../../data/CookingRecipeData";
import PlayerCookingRecipe from "../../../../core/database/game/models/PlayerCookingRecipe";

export const commandInfo: ITestCommand = {
	name: "learnrecipe",
	aliases: ["learnr"],
	commandFormat: "<recipe id>",
	typeWaited: { "recipe id": TypeKey.STRING },
	description: "Apprend une recette de cuisine au joueur testeur, même sans source pour l'apprendre (remèdes). Voir Core/resources/cooking/recipes/ pour les IDs, par exemple remedy_crystal_ointment."
};

const learnRecipeTestCommand: ExecuteTestCommandLike = async (player, args) => {
	const recipe = CookingRecipeDataController.instance.getById(args[0]);
	if (!recipe) {
		throw new Error("Id de recette inconnu !");
	}
	if (recipe.discoveredByDefault || await PlayerCookingRecipe.isRecipeDiscovered(player, recipe.id)) {
		return `Vous connaissez déjà la recette ${recipe.id}.`;
	}
	await PlayerCookingRecipe.discoverRecipe(player, recipe.id);
	return `Vous avez appris la recette ${recipe.id}.`;
};

commandInfo.execute = learnRecipeTestCommand;
