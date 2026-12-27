import { presentFields } from "../PresentFields";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	SmallEventAltarContributedPacket, SmallEventAltarNoContributionPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventAltarPacket";
import { SmallEventWithKarma } from "../../../../../Lib/src/packets/smallEvents/SmallEventPacket";
import { SmallEventBadPetPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventBadPetPacket";
import { SmallEventCartPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventCartPacket";
import { SmallEventFightPetPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventFightPetPacket";
import { SmallEventGardenerPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventGardenerPacket";
import {
	SmallEventGoToPVEIslandAcceptPacket, SmallEventGoToPVEIslandNotEnoughGemsPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventGoToPVEIslandPacket";
import {
	SmallEventGobletsGameMalus, SmallEventGobletsGamePacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventGobletsGamePacket";
import { SmallEventInteractOtherPlayersAcceptToGivePoorPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventInteractOtherPlayers";
import { SmallEventArenaVeteranDuelPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import { SmallEventLimogesPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventLimogesPacket";
import { SmallEventPetFoodPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventPetFoodPacket";
import {
	SmallEventRecipeShopAcceptedPacket, SmallEventRecipeShopCannotBuyPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventRecipeShopPacket";
import {
	SmallEventShopAcceptPacket, SmallEventShopCannotBuyPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventShopPacket";
import {
	SmallEventEpicItemShopAcceptPacket, SmallEventEpicItemShopCannotBuyPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventEpicItemShopPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	SmallEventChoiceResult, SmallEventChoiceResultRes
} from "../../../../../WsPackets/src/fromServer/smallEvents/SmallEventChoiceResultRes";
import {
	SMALL_EVENT_BAD_PET_ACTION_IDS, SMALL_EVENT_GOBLET_IDS,
	SmallEventBadPetActionId, SmallEventGobletId
} from "../../../../../WsPackets/src/fromServer/collectors";
import { PetSex } from "../../../../../WsPackets/src/objects/OwnedPet";
import {
	PlantConstants, PlantId, SEED_CONDITION_FAILURE
} from "../../../../../Lib/src/constants/PlantConstants";
import { RecipeShopSource } from "../../../../../Lib/src/packets/interaction/ReactionCollectorRecipeShopSmallEvent";
import { toRecipeShopSource } from "../collectors/mappings/SmallEventCollectorMappings";
import { fromServerTranslator } from "../FromServerTranslator";

const KARMA_FIELDS = ["karma", "karmaTier"] as const;

/** The place the player answered in and what the choice did to their karma come along with every result. */
function makeResult(packet: SmallEventWithKarma, result: SmallEventChoiceResult): Promise<SmallEventChoiceResultRes> {
	return asyncMakeFromServerPacket(SmallEventChoiceResultRes, {
		result,
		...packet.sceneries ? { sceneries: [...packet.sceneries] } : {},
		...packet.gear ? { gear: { ...packet.gear } } : {},
		...presentFields(packet, KARMA_FIELDS)
	});
}

type GobletsResult = Extract<SmallEventChoiceResult, { event: "goblets" }>;
type PetFoodResult = Extract<SmallEventChoiceResult, { event: "petFood" }>;
type GardenerResult = Extract<SmallEventChoiceResult, { event: "gardener" }>;

function recipeShopSource(source: RecipeShopSource): NonNullable<ReturnType<typeof toRecipeShopSource>> {
	const wireSource = toRecipeShopSource(source);
	if (wireSource === null) {
		throw new Error(`Unsupported recipe shop source: ${source}`);
	}
	return wireSource;
}

/** The figure a gardener's advice quotes, read from the seed it is about. */
function gardenerRequirement(packet: SmallEventGardenerPacket): Pick<GardenerResult, "requiredLevel" | "requiredMoney" | "innNightHours"> {
	if (packet.plantId <= 0) {
		return {};
	}
	const plantId = packet.plantId as PlantId;
	if (packet.conditionKey === SEED_CONDITION_FAILURE.NEED_LEVEL) {
		return { requiredLevel: PlantConstants.SEED_LEVEL_REQUIREMENTS[plantId] };
	}
	if (packet.conditionKey === SEED_CONDITION_FAILURE.NEED_MONEY) {
		return { requiredMoney: PlantConstants.SEED_COSTS[plantId] };
	}
	if (packet.conditionKey === SEED_CONDITION_FAILURE.NEED_NIGHT || packet.conditionKey === SEED_CONDITION_FAILURE.NEED_MOONLIGHT) {
		return { innNightHours: PlantConstants.INN_NIGHT_FAVOR_HOURS };
	}
	return {};
}

function badPetActionId(actionId: string): SmallEventBadPetActionId {
	if (Object.values(SMALL_EVENT_BAD_PET_ACTION_IDS).includes(actionId as SmallEventBadPetActionId)) {
		return actionId as SmallEventBadPetActionId;
	}
	throw new Error(`Unsupported bad pet action: ${actionId}`);
}

function petSex(sex: string): PetSex {
	if (sex === "m" || sex === "f") {
		return sex;
	}
	throw new Error(`Unsupported pet sex: ${sex}`);
}

function gobletId(goblet: string): SmallEventGobletId {
	if (Object.values(SMALL_EVENT_GOBLET_IDS).includes(goblet as SmallEventGobletId)) {
		return goblet as SmallEventGobletId;
	}
	throw new Error(`Unsupported goblet: ${goblet}`);
}

function gobletsMalus(malus: SmallEventGobletsGameMalus): GobletsResult["malus"] {
	return malus;
}

function petFoodOutcome(outcome: string): PetFoodResult["outcome"] {
	switch (outcome) {
		case "found_by_player":
		case "found_by_pet":
		case "found_anyway":
		case "nothing":
		case "pet_failed":
		case "player_failed":
			return outcome;
		default:
			throw new Error(`Unsupported pet food outcome: ${outcome}`);
	}
}

export default class SmallEventChoiceResultServerTranslator {
	@fromServerTranslator(SmallEventAltarNoContributionPacket, SmallEventChoiceResultRes)
	public static altarNotContributed(_context: PacketContext, packet: SmallEventAltarNoContributionPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "altar", outcome: "notContributed", amount: packet.amount, current: packet.newPoolAmount, threshold: packet.poolThreshold, canAfford: packet.hasEnoughMoney
		});
	}

	@fromServerTranslator(SmallEventAltarContributedPacket, SmallEventChoiceResultRes)
	public static altarContributed(_context: PacketContext, packet: SmallEventAltarContributedPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "altar", outcome: "contributed", amount: packet.amount, current: packet.newPoolAmount, threshold: packet.poolThreshold, blessingTriggered: packet.blessingTriggered, blessingType: packet.blessingType, bonusGems: packet.bonusGems, bonusItemGiven: packet.bonusItemGiven, badgeAwarded: packet.badgeAwarded, ...packet.stonesVibrating ? { stonesVibrating: true } : {}
		});
	}

	@fromServerTranslator(SmallEventBadPetPacket, SmallEventChoiceResultRes)
	public static badPet(_context: PacketContext, packet: SmallEventBadPetPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "badPet", outcome: "resolved", loveLost: packet.loveLost, actionId: badPetActionId(packet.interactionType), petId: packet.petId, sex: petSex(packet.sex), ...packet.petNickname === undefined ? {} : { petNickname: packet.petNickname }
		});
	}

	@fromServerTranslator(SmallEventCartPacket, SmallEventChoiceResultRes)
	public static cart(_context: PacketContext, packet: SmallEventCartPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "cart",
			outcome: "resolved",
			accepted: packet.travelDone.isAccepted,
			canAfford: packet.travelDone.hasEnoughMoney,
			isScam: packet.isScam,
			isDisplayed: packet.isDisplayed,
			pointsWon: packet.pointsWon,
			...presentFields(packet, ["price", "arrivalMapId"])
		});
	}

	@fromServerTranslator(SmallEventFightPetPacket, SmallEventChoiceResultRes)
	public static fightPet(_context: PacketContext, packet: SmallEventFightPetPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "fightPet", outcome: packet.isSuccess ? "success" : "failure", actionId: packet.fightPetActionId, isFemale: packet.isFemale
		});
	}

	@fromServerTranslator(SmallEventGardenerPacket, SmallEventChoiceResultRes)
	public static gardener(_context: PacketContext, packet: SmallEventGardenerPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "gardener",
			outcome: "resolved",
			interactionName: packet.interactionName,
			conditionKey: packet.conditionKey,
			plantId: packet.plantId,
			materialId: packet.materialId,
			cost: packet.cost,
			...packet.isFirstEncounter === undefined ? {} : { isFirstEncounter: packet.isFirstEncounter },
			...packet.sentToHomeStorage === undefined ? {} : { sentToHomeStorage: packet.sentToHomeStorage },
			...packet.consolation ? { consolation: packet.consolation } : {},
			...gardenerRequirement(packet)
		});
	}

	@fromServerTranslator(SmallEventGoToPVEIslandAcceptPacket, SmallEventChoiceResultRes)
	public static pveIslandAccepted(_context: PacketContext, packet: SmallEventGoToPVEIslandAcceptPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "pveIsland", outcome: "accepted", alone: packet.alone, pointsWon: packet.pointsWon
		});
	}

	@fromServerTranslator(SmallEventGoToPVEIslandNotEnoughGemsPacket, SmallEventChoiceResultRes)
	public static pveIslandCannotBuy(_context: PacketContext, packet: SmallEventGoToPVEIslandNotEnoughGemsPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "pveIsland", outcome: "notEnoughGems"
		});
	}

	@fromServerTranslator(SmallEventGobletsGamePacket, SmallEventChoiceResultRes)
	public static goblets(_context: PacketContext, packet: SmallEventGobletsGamePacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "goblets", outcome: "resolved", malus: gobletsMalus(packet.malus), goblet: gobletId(packet.goblet), value: packet.value, ...packet.extraDamage ? { extraDamage: packet.extraDamage } : {}
		});
	}

	@fromServerTranslator(SmallEventInteractOtherPlayersAcceptToGivePoorPacket, SmallEventChoiceResultRes)
	public static interactPoorDonated(_context: PacketContext, packet: SmallEventInteractOtherPlayersAcceptToGivePoorPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "interactPoor", outcome: "donated"
		});
	}

	@fromServerTranslator(SmallEventArenaVeteranDuelPacket, SmallEventChoiceResultRes)
	public static arenaVeteranDuel(_context: PacketContext, packet: SmallEventArenaVeteranDuelPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "arenaVeteranDuel", outcome: packet.outcome
		});
	}

	@fromServerTranslator(SmallEventLimogesPacket, SmallEventChoiceResultRes)
	public static limoges(_context: PacketContext, packet: SmallEventLimogesPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "limoges", outcome: packet.isSuccess ? "success" : "failure", shouldHaveAccepted: packet.shouldHaveAccepted, ...packet.reward === undefined ? {} : { reward: { ...packet.reward } }, ...packet.penalty === undefined ? {} : { penalty: { ...packet.penalty } }, ...packet.extraDamage ? { extraDamage: packet.extraDamage } : {}
		});
	}

	@fromServerTranslator(SmallEventPetFoodPacket, SmallEventChoiceResultRes)
	public static petFood(_context: PacketContext, packet: SmallEventPetFoodPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "petFood", outcome: petFoodOutcome(packet.outcome), foodType: packet.foodType, petSex: petSex(packet.petSex), loveChange: packet.loveChange, ...packet.timeLost === undefined ? {} : { timeLostMinutes: packet.timeLost }
		});
	}

	@fromServerTranslator(SmallEventRecipeShopAcceptedPacket, SmallEventChoiceResultRes)
	public static recipeAccepted(_context: PacketContext, packet: SmallEventRecipeShopAcceptedPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "recipeShop", outcome: "accepted", source: recipeShopSource(packet.source), recipe: packet.recipe, recipeCost: packet.recipeCost
		});
	}

	@fromServerTranslator(SmallEventRecipeShopCannotBuyPacket, SmallEventChoiceResultRes)
	public static recipeCannotBuy(_context: PacketContext, packet: SmallEventRecipeShopCannotBuyPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "recipeShop", outcome: "cannotBuy", source: recipeShopSource(packet.source)
		});
	}

	@fromServerTranslator(SmallEventShopAcceptPacket, SmallEventChoiceResultRes)
	public static shopPurchased(_context: PacketContext, packet: SmallEventShopAcceptPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "shop", outcome: "purchased"
		});
	}

	@fromServerTranslator(SmallEventShopCannotBuyPacket, SmallEventChoiceResultRes)
	public static shopCannotBuy(_context: PacketContext, packet: SmallEventShopCannotBuyPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "shop", outcome: "cannotBuy"
		});
	}

	@fromServerTranslator(SmallEventEpicItemShopAcceptPacket, SmallEventChoiceResultRes)
	public static epicShopPurchased(_context: PacketContext, packet: SmallEventEpicItemShopAcceptPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "epicShop", outcome: "purchased"
		});
	}

	@fromServerTranslator(SmallEventEpicItemShopCannotBuyPacket, SmallEventChoiceResultRes)
	public static epicShopCannotBuy(_context: PacketContext, packet: SmallEventEpicItemShopCannotBuyPacket): Promise<SmallEventChoiceResultRes> {
		return makeResult(packet, {
			event: "epicShop", outcome: "cannotBuy"
		});
	}
}
