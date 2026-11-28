import {
	describe, expect, it, vi
} from "vitest";
import { openRecipeShopOffer } from "../../../src/core/smallEvents/recipeShopOffer";
import { RecipeDiscoveryService } from "../../../src/core/cooking/RecipeDiscoveryService";
import { notifyRecipesDiscovered } from "../../../src/core/quests/CookingRecipesQuest";
import { RecipeDiscoverySource } from "../../../../Lib/src/constants/CookingConstants";
import { RecipeShopSource } from "../../../../Lib/src/packets/interaction/ReactionCollectorRecipeShopSmallEvent";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	SmallEventRecipeShopAcceptedPacket, SmallEventRecipeShopCannotBuyPacket, SmallEventRecipeShopRefusedPacket
} from "../../../../Lib/src/packets/smallEvents/SmallEventRecipeShopPacket";
import { SmallEventFuncs } from "../../../src/data/SmallEvent";
import {
	createTestPlayer, packetsOf, reactWith, runSmallEvent, SmallEventRun, TestPlayer, useSmallEventHarness
} from "./SmallEventHarness";

vi.mock("../../../src/core/utils/withLockedPlayerAndMissionsSafe", async () => ({
	withLockedPlayerAndMissionsSafe: (await import("./SmallEventHarness")).lockedPlayerPassthrough
}));

vi.mock("../../../src/core/quests/CookingRecipesQuest", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/quests/CookingRecipesQuest")>(),
	notifyRecipesDiscovered: vi.fn().mockResolvedValue(undefined)
}));

const recipe = RecipeDiscoveryService.getSourceRecipes(RecipeDiscoverySource.FARMER)[0];

/**
 * Small event doing nothing but offering the first farmer recipe
 */
const offerFarmerRecipe: SmallEventFuncs = {
	canBeExecuted: () => true,
	executeSmallEvent: (player, {
		response, context
	}) => {
		openRecipeShopOffer({
			response,
			player,
			context,
			source: RecipeShopSource.FARMER,
			offer: {
				recipe,
				cost: 15
			}
		});
		return Promise.resolve();
	}
};

async function offer(player: TestPlayer, bought = true): Promise<SmallEventRun> {
	vi.spyOn(RecipeDiscoveryService, "discoverAndPay").mockResolvedValue(bought);
	vi.mocked(notifyRecipesDiscovered).mockClear();
	return await runSmallEvent(offerFarmerRecipe, player);
}

describe("recipe shop offer", () => {
	useSmallEventHarness();

	it("teaches the bought recipe and makes the recipes quest progress", async () => {
		const player = createTestPlayer();
		const response = await reactWith(await offer(player), ReactionCollectorAcceptReaction);

		expect(RecipeDiscoveryService.discoverAndPay).toHaveBeenCalledWith({
			player,
			recipeId: recipe.id,
			cost: 15,
			response
		});
		expect(packetsOf(response, SmallEventRecipeShopAcceptedPacket)[0]).toMatchObject({
			source: RecipeShopSource.FARMER,
			recipe: RecipeDiscoveryService.toDisplayInfo(recipe),
			recipeCost: 15
		});
		expect(notifyRecipesDiscovered).toHaveBeenCalledWith(response, player, [RecipeDiscoveryService.toDisplayInfo(recipe)]);
	});

	it("teaches nothing when the player can no longer pay", async () => {
		const response = await reactWith(await offer(createTestPlayer(), false), ReactionCollectorAcceptReaction);

		expect(packetsOf(response, SmallEventRecipeShopCannotBuyPacket)).toHaveLength(1);
		expect(notifyRecipesDiscovered).not.toHaveBeenCalled();
	});

	it("teaches nothing when the player refuses", async () => {
		const response = await reactWith(await offer(createTestPlayer()), ReactionCollectorRefuseReaction);

		expect(packetsOf(response, SmallEventRecipeShopRefusedPacket)).toHaveLength(1);
		expect(RecipeDiscoveryService.discoverAndPay).not.toHaveBeenCalled();
		expect(notifyRecipesDiscovered).not.toHaveBeenCalled();
	});
});
