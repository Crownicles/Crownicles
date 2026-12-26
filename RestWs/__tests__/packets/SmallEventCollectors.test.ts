import {
	describe, expect, it
} from "vitest";
import {
	ReactionCollectorCreationPacket
} from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	ReactionCollectorItemAccept,
	ReactionCollectorItemAcceptData
} from "../../../Lib/src/packets/interaction/ReactionCollectorItemAccept";
import {
	ReactionCollectorItemChoice,
	ReactionCollectorItemChoiceData,
	ReactionCollectorItemChoiceItemReaction
} from "../../../Lib/src/packets/interaction/ReactionCollectorItemChoice";
import {
	ReactionCollectorAltar, ReactionCollectorAltarContributeReaction
} from "../../../Lib/src/packets/interaction/ReactionCollectorAltar";
import {
	ReactionCollectorBadPetReaction, ReactionCollectorBadPetSmallEvent
} from "../../../Lib/src/packets/interaction/ReactionCollectorBadPetSmallEvent";
import {ReactionCollectorGardener} from "../../../Lib/src/packets/interaction/ReactionCollectorGardener";
import {ReactionCollectorCart} from "../../../Lib/src/packets/interaction/ReactionCollectorCart";
import {
	ReactionCollectorFightPet, ReactionCollectorFightPetReaction
} from "../../../Lib/src/packets/interaction/ReactionCollectorFightPet";
import {
	ReactionCollectorGobletsGame
} from "../../../Lib/src/packets/interaction/ReactionCollectorGobletsGame";
import {ReactionCollectorInteractOtherPlayersPoor} from "../../../Lib/src/packets/interaction/ReactionCollectorInteractOtherPlayers";
import {ReactionCollectorLimoges} from "../../../Lib/src/packets/interaction/ReactionCollectorLimoges";
import {ReactionCollectorLottery} from "../../../Lib/src/packets/interaction/ReactionCollectorLottery";
import {ReactionCollectorPetFoodSmallEvent} from "../../../Lib/src/packets/interaction/ReactionCollectorPetFoodSmallEvent";
import {ReactionCollectorGoToPVEIsland} from "../../../Lib/src/packets/interaction/ReactionCollectorGoToPVEIsland";
import {ReactionCollectorShopSmallEvent} from "../../../Lib/src/packets/interaction/ReactionCollectorShopSmallEvent";
import {ReactionCollectorEpicShopSmallEvent} from "../../../Lib/src/packets/interaction/ReactionCollectorEpicShopSmallEvent";
import {
	ReactionCollectorRecipeShopSmallEvent, RecipeShopSource
} from "../../../Lib/src/packets/interaction/ReactionCollectorRecipeShopSmallEvent";
import {ReactionCollectorWitch} from "../../../Lib/src/packets/interaction/ReactionCollectorWitch";
import {PlantId} from "../../../Lib/src/constants/PlantConstants";
import {
	GENERIC_REACTION_KINDS, ITEM_DATA_KINDS, ITEM_REACTION_KINDS,
	SMALL_EVENT_DATA_KINDS, SMALL_EVENT_REACTION_KINDS
} from "../../../WsPackets/src/fromServer/collectors";
import {mapCollectorCreation} from "../../src/packets/fromServer/collectors/ReactionCollectorMapper";

const END_TIME = 1_700_000_000_000;

function map(packet: ReactionCollectorCreationPacket): ReturnType<typeof mapCollectorCreation> {
	return mapCollectorCreation(packet);
}

describe("small-event collector mappings", () => {
	it("maps every small-event data payload", () => {
		const badPetReaction = new ReactionCollectorBadPetReaction();
		badPetReaction.id = "plead";
		const fightPetReaction = new ReactionCollectorFightPetReaction();
		fightPetReaction.actionId = "attack";
		const shopItem = {
			id: 7,
			rarity: 1,
			itemCategory: 0,
			itemLevel: 2,
			attack: {baseValue: 1, upgradeValue: 2, maxValue: 3},
			defense: {baseValue: 1, upgradeValue: 2, maxValue: 3},
			speed: {baseValue: 1, upgradeValue: 2, maxValue: 3}
		};

		const packets: [string, ReactionCollectorCreationPacket][] = [
			[SMALL_EVENT_DATA_KINDS.ALTAR, new ReactionCollectorAltar([1, 5], {amount: 10, threshold: 100}, true).creationPacket("altar", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.BAD_PET, new ReactionCollectorBadPetSmallEvent({petId: 2, sex: "m", petNickname: "Milo"}, [badPetReaction]).creationPacket("bad-pet", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.CART, new ReactionCollectorCart({isDisplayed: true, id: 4, type: "vi"}, 200).creationPacket("cart", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.FIGHT_PET, new ReactionCollectorFightPet(4, false, [fightPetReaction]).creationPacket("fight-pet", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.GARDENER, new ReactionCollectorGardener(PlantId.COMMON_HERB, 10, "paid", true).creationPacket("gardener", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.GOBLETS_GAME, new ReactionCollectorGobletsGame().creationPacket("goblets", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS, new ReactionCollectorInteractOtherPlayersPoor("other-player", 4).creationPacket("interact", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.LIMOGES, new ReactionCollectorLimoges("question-1").creationPacket("limoges", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.LOTTERY, new ReactionCollectorLottery().creationPacket("lottery", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.PET_FOOD, new ReactionCollectorPetFoodSmallEvent("meat", "f").creationPacket("pet-food", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.PVE_ISLAND, new ReactionCollectorGoToPVEIsland(3, 80, 100).creationPacket("pve-island", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.SHOP, new ReactionCollectorShopSmallEvent({item: shopItem, price: 200}).creationPacket("shop", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.EPIC_SHOP, new ReactionCollectorEpicShopSmallEvent({item: shopItem, price: 500, tip: true}).creationPacket("epic-shop", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.RECIPE_SHOP, new ReactionCollectorRecipeShopSmallEvent({
				source: RecipeShopSource.FARMER,
				recipe: {recipeId: "healthPotion", level: 2, recipeType: "POTION_HEALTH"},
				recipeCost: 300
			}).creationPacket("recipe-shop", END_TIME)],
			[SMALL_EVENT_DATA_KINDS.WITCH, new ReactionCollectorWitch([{id: "advice"}]).creationPacket("witch", END_TIME)]
		];

		for (const [expectedType, packet] of packets) {
			expect(map(packet).data.type).toBe(expectedType);
		}
	});

	it("keeps altar contributions in the positions sent by Core", () => {
		const packet = new ReactionCollectorAltar([1, 5], {amount: 10, threshold: 100}, true).creationPacket("altar", END_TIME);
		const mapped = map(packet);

		expect(mapped.reactions.map(reaction => reaction.type)).toStrictEqual([
			SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE,
			SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE,
			GENERIC_REACTION_KINDS.REFUSE
		]);
		expect(mapped.reactions[1]).toStrictEqual({
			type: SMALL_EVENT_REACTION_KINDS.ALTAR_CONTRIBUTE,
			data: {amount: 5}
		});
	});

	it("keeps family-specific choices instead of collapsing them to unknown", () => {
		const badPetReaction = new ReactionCollectorBadPetReaction();
		badPetReaction.id = "plead";
		const badPet = map(new ReactionCollectorBadPetSmallEvent({petId: 2, sex: "m"}, [badPetReaction]).creationPacket("bad-pet", END_TIME));
		const goblets = map(new ReactionCollectorGobletsGame().creationPacket("goblets", END_TIME));
		const witch = map(new ReactionCollectorWitch([{id: "ingredient"}]).creationPacket("witch", END_TIME));

		expect(badPet.reactions[0]).toStrictEqual({
			type: SMALL_EVENT_REACTION_KINDS.BAD_PET,
			data: {id: "plead"}
		});
		expect(goblets.reactions[1]).toStrictEqual({
			type: SMALL_EVENT_REACTION_KINDS.GOBLETS_GAME,
			data: {id: "biggest", strategy: "safe"}
		});
		expect(witch.reactions[0]).toStrictEqual({
			type: SMALL_EVENT_REACTION_KINDS.WITCH,
			data: {id: "ingredient"}
		});
	});

	it("does not expose player identifiers or invalid ranks", () => {
		const ranked = map(new ReactionCollectorInteractOtherPlayersPoor("other-player", 4).creationPacket("ranked", END_TIME));
		const unranked = map(new ReactionCollectorInteractOtherPlayersPoor("other-player", 0).creationPacket("unranked", END_TIME));

		expect(ranked.data).toEqual({type: SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS, data: {rank: 4}});
		expect(unranked.data).toEqual({type: SMALL_EVENT_DATA_KINDS.INTERACT_OTHER_PLAYERS, data: {}});
	});

	it("maps item reward collectors without changing their choice order", () => {
		const itemDetails = {
			id: 7,
			rarity: 1,
			itemCategory: 0,
			itemLevel: 2,
			attack: {baseValue: 1, upgradeValue: 2, maxValue: 3},
			defense: {baseValue: 1, upgradeValue: 2, maxValue: 3},
			speed: {baseValue: 1, upgradeValue: 2, maxValue: 3}
		};
		const foundItem = {...itemDetails, id: 8};
		const itemChoiceData = new ReactionCollectorItemChoiceData();
		itemChoiceData.foundItem = foundItem;
		const itemReaction = new ReactionCollectorItemChoiceItemReaction();
		itemReaction.slot = 2;
		itemReaction.itemWithDetails = itemDetails;

		const choice = map(new ReactionCollectorItemChoice(
			itemChoiceData,
			[itemReaction],
			true
		).creationPacket("item-choice", END_TIME));
		const acceptData = new ReactionCollectorItemAcceptData();
		acceptData.itemWithDetails = itemDetails;
		acceptData.foundItem = foundItem;
		const accept = map(new ReactionCollectorItemAccept(acceptData, true).creationPacket("item-accept", END_TIME));

		expect(choice.data).toStrictEqual({
			type: ITEM_DATA_KINDS.CHOICE,
			data: {foundItem}
		});
		expect(choice.reactions.map(reaction => reaction.type)).toStrictEqual([
			ITEM_REACTION_KINDS.CHOICE_ITEM,
			ITEM_REACTION_KINDS.CHOICE_DRINK_POTION,
			ITEM_REACTION_KINDS.CHOICE_REFUSE
		]);
		expect(choice.reactions[0]).toStrictEqual({
			type: ITEM_REACTION_KINDS.CHOICE_ITEM,
			data: {slot: 2, itemWithDetails: itemDetails}
		});
		expect(accept.data).toStrictEqual({
			type: ITEM_DATA_KINDS.ACCEPT,
			data: {itemWithDetails: itemDetails, foundItem}
		});
		expect(accept.reactions.map(reaction => reaction.type)).toStrictEqual([
			GENERIC_REACTION_KINDS.ACCEPT,
			ITEM_REACTION_KINDS.ACCEPT_DRINK_POTION,
			GENERIC_REACTION_KINDS.REFUSE
		]);
	});
});