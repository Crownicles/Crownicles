import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/farmer";
import { openRecipeShopOffer } from "../../../src/core/smallEvents/recipeShopOffer";
import { Guilds } from "../../../src/core/database/game/models/Guild";
import PlayerCookingRecipe from "../../../src/core/database/game/models/PlayerCookingRecipe";
import { giveItemToPlayer } from "../../../src/core/utils/ItemUtils";
import { buildPlayer } from "../database/models/PlayerRowFixture";
import { SmallEventExecutionContext } from "../../../src/data/SmallEvent";
import { ReactionCollectorCreationPacket } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { SmallEventFarmerPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventFarmerPacket";

vi.mock("../../../src/core/smallEvents/recipeShopOffer", () => ({ openRecipeShopOffer: vi.fn() }));

describe("farmer recipes without a guild", () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
	});

	it.each([false, true])("offers stew unless the item already needs a choice: %s", async needsChoice => {
		vi.spyOn(Guilds, "getById").mockResolvedValue(null);
		vi.spyOn(PlayerCookingRecipe, "isRecipeDiscovered").mockResolvedValue(false);
		vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockResolvedValue([]);
		vi.mocked(giveItemToPlayer).mockImplementationOnce(async response => {
			if (needsChoice) {
				response.push(new ReactionCollectorCreationPacket());
			}
		});
		const execution = { response: [], context: {}, playerActiveObjects: {} } as SmallEventExecutionContext;
		await smallEventFuncs.executeSmallEvent(buildPlayer({ money: 15 }), execution);
		if (needsChoice) {
			expect(openRecipeShopOffer).not.toHaveBeenCalled();
			expect(execution.response.at(-1)).toBeInstanceOf(SmallEventFarmerPacket);
			expect(execution.response.at(-1)).toMatchObject({ interactionName: "itemNoGuild" });
		}
		else {
			expect(openRecipeShopOffer).toHaveBeenCalledWith(expect.objectContaining({
				farmer: expect.objectContaining({ interactionName: "itemNoGuild" }),
				offer: expect.objectContaining({ recipe: expect.objectContaining({ id: "remedy_hot_soup" }), cost: 15 })
			}));
		}
	});
});

vi.mock("../../../src/core/utils/ItemUtils", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/utils/ItemUtils")>(),
	generateRandomItem: vi.fn(),
	giveItemToPlayer: vi.fn()
}));
