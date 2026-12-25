import {
	ExecuteTestCommandLike, ITestCommand, TypeKey
} from "../../../../core/CommandsTest";
import { CookingRecipeDataController } from "../../../../data/CookingRecipeData";
import PlayerCookingRecipe from "../../../../core/database/game/models/PlayerCookingRecipe";
import { RecipeDiscoveryService } from "../../../../core/cooking/RecipeDiscoveryService";
import { buildRecipesQuestPackets } from "../../../../core/quests/CookingRecipesQuest";

export const commandInfo: ITestCommand = {
	name: "learnrecipe",
	aliases: ["learnr"],
	commandFormat: "<recipe id>",
	typeWaited: { "recipe id": TypeKey.STRING },
	description: "Apprend une recette au joueur testeur, avec sa première dose pour un remède. Voir Core/resources/cooking/recipes/ pour les IDs, par exemple remedy_healing_balm."
};

const learnRecipeTestCommand: ExecuteTestCommandLike = async (player, args, response) => {
	const recipe = CookingRecipeDataController.instance.getById(args[0]);
	if (!recipe) {
		throw new Error("Id de recette inconnu !");
	}
	if (recipe.discoveredByDefault || await PlayerCookingRecipe.isRecipeDiscovered(player, recipe.id)) {
		return `Vous connaissez déjà la recette ${recipe.id}.`;
	}
	const recipesKnownBefore = await PlayerCookingRecipe.getDiscoveredRecipeIds(player);
	await PlayerCookingRecipe.discoverRecipe(player, recipe.id, undefined, response);
	response.push(...await buildRecipesQuestPackets(player, recipesKnownBefore, [RecipeDiscoveryService.toDisplayInfo(recipe)]));
	return `Vous avez appris la recette ${recipe.id}.`;
};

commandInfo.execute = learnRecipeTestCommand;
