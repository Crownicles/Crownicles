import {
	ReactionCollectorDataKind, ReactionCollectorReactionKind
} from "../ReactionCollectorProtocol";
import { PetSex } from "../../../objects/OwnedPet";
import { ItemWithDetails } from "../../../objects/ItemWithDetails";
import { FighterAffection } from "../../../objects/Fight";
import { RecipeDisplay } from "../../../objects/RecipeDisplay";
import { KarmaPriceReaction } from "../../../objects/KarmaPriceReaction";

export const SMALL_EVENT_FOOD_TYPES = {
	BAD_SMELL: "badSmell",
	VEGETARIAN: "vegetarian",
	MEAT: "meat",
	GOOD_SMELL: "goodSmell",
	SOUP: "soup"
} as const;

export type SmallEventFoodType = typeof SMALL_EVENT_FOOD_TYPES[keyof typeof SMALL_EVENT_FOOD_TYPES];

export const SMALL_EVENT_RECIPE_SHOP_SOURCES = {
	FARMER: "farmer",
	GASPARD_JO: "gaspardJo"
} as const;

export type SmallEventRecipeShopSource = typeof SMALL_EVENT_RECIPE_SHOP_SOURCES[keyof typeof SMALL_EVENT_RECIPE_SHOP_SOURCES];

export const SMALL_EVENT_BAD_PET_ACTION_IDS = {
	INTIMIDATE: "intimidate",
	PLEAD: "plead",
	GIVE_MEAT: "giveMeat",
	GIVE_VEG: "giveVeg",
	FLEE: "flee",
	HIDE: "hide",
	WAIT: "wait",
	PROTECT: "protect",
	DISTRACT: "distract",
	CALM: "calm",
	IMPOSER: "imposer",
	ENERGIZE: "energize"
} as const;

export type SmallEventBadPetActionId = typeof SMALL_EVENT_BAD_PET_ACTION_IDS[keyof typeof SMALL_EVENT_BAD_PET_ACTION_IDS];

export const GARDENER_CONDITION_KEYS = [
	"free",
	"paid",
	"paidAccepted",
	"night",
	"flyingPet",
	"nocturnalPet",
	"innNight",
	"herbivorePet",
	"legendaryHerbivorePet",
	"mage",
	"firePet",
	"fireItem",
	"carnivorePet",
	"needLevel",
	"needGarden",
	"needMoney",
	"needMoonlight",
	"needNight",
	"needHerbivorePet",
	"needLegendaryHerbivorePet",
	"needFireAffinity",
	"needCarnivorePet",
	"seedSlotFull",
	"allSeedsObtained",
	"noPlantSpace",
	"refused",
	"none",
	"tipBuyHome",
	"tipUpgradeForGarden",
	"tipPlantSeed",
	"tipHarvestReady",
	"tipEmptyPlots",
	"tipUpgradeSoil",
	"tipGeneric"
] as const;

export type GardenerConditionKey = typeof GARDENER_CONDITION_KEYS[number];

export const SMALL_EVENT_GOBLET_IDS = {
	METAL: "metal",
	BIGGEST: "biggest",
	SPARKLING: "sparkling",
	CRACKED: "cracked"
} as const;

export type SmallEventGobletId = typeof SMALL_EVENT_GOBLET_IDS[keyof typeof SMALL_EVENT_GOBLET_IDS];

export const SMALL_EVENT_GOBLET_STRATEGIES = {
	CLASSIC: "classic",
	SAFE: "safe",
	RISKY: "risky",
	GAMBLER: "gambler"
} as const;

export type SmallEventGobletStrategy = typeof SMALL_EVENT_GOBLET_STRATEGIES[keyof typeof SMALL_EVENT_GOBLET_STRATEGIES];

/** An affection of the player may hide what the choices are: only their emojis are shown. */
type MaskableChoices = { choicesMasked?: boolean };

declare module "../ReactionCollectorProtocol" {
	interface ReactionCollectorDataPayloads {
		smallEventAltar: {
			poolAmount: number;
			poolThreshold: number;

			/** A star makes the Echo Stones vibrate: offerings weigh more in the pool. */
			stonesVibrating: boolean;
		};
		smallEventBadPet: {
			petId: number;
			sex: PetSex;
			petNickname?: string;
			choicesMasked?: boolean;
		};
		smallEventCart: {
			displayedDestination: {
				isDisplayed: boolean;
				id?: number;
				type?: string;

				/** The driver names the destination, but the affection of the player keeps them from knowing where it is. */
				hiddenByAffection?: boolean;
			};
			price: number;
		};
		smallEventFightPet: {
			petId: number;
			isFemale: boolean;
			choicesMasked?: boolean;
		};
		smallEventGardener: {
			cost: number;
			conditionKey: GardenerConditionKey;
			isFirstEncounter?: boolean;
		};
		smallEventGobletsGame: MaskableChoices;
		smallEventInteractOtherPlayers: {
			rank?: number;

			/** Resolved by RestWs: the player identifier never leaves the server. */
			playerName?: string;
		};
		smallEventLimoges: {
			questionId: string;
			choicesMasked?: boolean;
		};
		smallEventLottery: MaskableChoices;
		smallEventPetFood: {
			foodType: SmallEventFoodType;
			petSex: PetSex;
			choicesMasked?: boolean;
		};
		smallEventPveIsland: {
			price: number;
			energy: {
				current: number;
				max: number;
			};

			/** The affection whose fear keeps the player from boarding: only refusing is offered. */
			fearAffectionId?: string;
		};
		smallEventArenaVeteranDuel: {
			monsterId: string;
			monsterLevel: number;
			energy: {
				current: number;
				max: number;
			};

			/** The affection the duel is fought with, whatever the player's own. */
			affection: FighterAffection;

			/** The player already met the rival, who is not introduced again. */
			rivalIntroduced: boolean;

			/** The player is already wounded: the rival does not have to wound them. */
			alreadyWounded: boolean;
		};
		smallEventShop: {
			item: ItemWithDetails;
			price: number;
			karmaReaction?: KarmaPriceReaction;
		};
		smallEventEpicShop: {
			item: ItemWithDetails;
			price: number;
			tip: boolean;
			karmaReaction?: KarmaPriceReaction;
		};
		smallEventRecipeShop: {
			source: SmallEventRecipeShopSource;
			recipe: RecipeDisplay;
			recipeCost: number;
		};
		smallEventWitch: MaskableChoices;
	}

	interface ReactionCollectorReactionPayloads {
		smallEventAltarContribute: {
			amount: number;
		};
		smallEventBadPet: {
			id: SmallEventBadPetActionId;
		};
		smallEventFightPet: {
			actionId: string;
		};
		smallEventGobletsGame: {
			id?: SmallEventGobletId;
			strategy?: SmallEventGobletStrategy;
		};
		smallEventLotteryEasy: Record<string, never>;
		smallEventLotteryMedium: Record<string, never>;
		smallEventLotteryHard: Record<string, never>;
		smallEventPetFoodInvestigate: Record<string, never>;
		smallEventPetFoodSendPet: Record<string, never>;
		smallEventPetFoodContinue: Record<string, never>;
		smallEventWitch: {
			id: string;
		};
	}
}

export const SMALL_EVENT_DATA_KINDS = {
	ALTAR: "smallEventAltar",
	BAD_PET: "smallEventBadPet",
	CART: "smallEventCart",
	FIGHT_PET: "smallEventFightPet",
	GARDENER: "smallEventGardener",
	GOBLETS_GAME: "smallEventGobletsGame",
	INTERACT_OTHER_PLAYERS: "smallEventInteractOtherPlayers",
	LIMOGES: "smallEventLimoges",
	LOTTERY: "smallEventLottery",
	PET_FOOD: "smallEventPetFood",
	PVE_ISLAND: "smallEventPveIsland",
	ARENA_VETERAN_DUEL: "smallEventArenaVeteranDuel",
	SHOP: "smallEventShop",
	EPIC_SHOP: "smallEventEpicShop",
	RECIPE_SHOP: "smallEventRecipeShop",
	WITCH: "smallEventWitch"
} as const satisfies Record<string, ReactionCollectorDataKind>;

export const SMALL_EVENT_REACTION_KINDS = {
	ALTAR_CONTRIBUTE: "smallEventAltarContribute",
	BAD_PET: "smallEventBadPet",
	FIGHT_PET: "smallEventFightPet",
	GOBLETS_GAME: "smallEventGobletsGame",
	LOTTERY_EASY: "smallEventLotteryEasy",
	LOTTERY_MEDIUM: "smallEventLotteryMedium",
	LOTTERY_HARD: "smallEventLotteryHard",
	PET_FOOD_INVESTIGATE: "smallEventPetFoodInvestigate",
	PET_FOOD_SEND_PET: "smallEventPetFoodSendPet",
	PET_FOOD_CONTINUE: "smallEventPetFoodContinue",
	WITCH: "smallEventWitch"
} as const satisfies Record<string, ReactionCollectorReactionKind>;
