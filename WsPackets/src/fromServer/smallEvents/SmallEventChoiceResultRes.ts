import { FromServerPacket } from "../FromServerPacket";
import { KarmaTier } from "../../objects/Karma";
import { PetSex } from "../../objects/OwnedPet";
import { RecipeDisplay } from "../../objects/RecipeDisplay";
import { ExtraDamage } from "../../objects/Affection";
import { Scenery } from "../../objects/Scenery";
import { ShownGear } from "../../objects/ShownGear";
import type {
	SmallEventBadPetActionId, SmallEventGobletId, SmallEventRecipeShopSource
} from "../collectors";

export type SmallEventChoiceResult =
	| {
		event: "altar"; outcome: "notContributed"; amount: number; current: number; threshold: number; canAfford: boolean;
	}
	| {
		event: "altar"; outcome: "contributed"; amount: number; current: number; threshold: number; blessingTriggered: boolean; blessingType: number; bonusGems: number; bonusItemGiven: boolean; badgeAwarded: boolean; stonesVibrating?: boolean;
	}
	| {
		event: "badPet"; outcome: "resolved"; loveLost: number; actionId: SmallEventBadPetActionId; petId: number; sex: PetSex; petNickname?: string;
	}
	| {
		event: "cart";
		outcome: "resolved";
		accepted: boolean;
		canAfford: boolean;
		isScam: boolean;
		isDisplayed: boolean;
		pointsWon: number;

		/** What the ride cost, and where it left the player unless an affection keeps them from knowing it. */
		price?: number;
		arrivalMapId?: number;
	}
	| {
		event: "fightPet"; outcome: "success" | "failure"; actionId: string; isFemale: boolean;
	}
	| {
		event: "gardener";
		outcome: "resolved";
		interactionName: string;
		conditionKey: string;
		plantId: number;
		materialId: number;
		cost: number;

		/** Only set when the gardener speaks first; an answer to his offer carries no story. */
		isFirstEncounter?: boolean;

		/** What the advice asks the player to reach before the seed can be offered. */
		requiredLevel?: number;
		requiredMoney?: number;

		/** How recent a night at the inn must be to stand in for a night encounter. */
		innNightHours?: number;

		/** Only set when the gifted plant went straight to the home chest, the plant inventory being linked to it. */
		sentToHomeStorage?: boolean;

		/** The gift given instead of a seed the player cannot have yet. */
		consolation?: {
			plantId: number; sentToHomeStorage: boolean;
		} | { materialId: number };
	}
	| {
		event: "pveIsland"; outcome: "accepted"; alone: boolean; pointsWon: number;
	}
	| {
		event: "pveIsland"; outcome: "notEnoughGems";
	}
	| {
		event: "goblets"; outcome: "resolved"; malus: "life" | "time" | "nothing" | "end" | "item"; goblet: SmallEventGobletId; value: number; extraDamage?: ExtraDamage;
	}
	| {
		event: "interactPoor"; outcome: "donated";
	}

	// The duel against the rival of the arena veteran: the talisman comes with the victory
	| {
		event: "arenaVeteranDuel"; outcome: "refused" | "won" | "lost";
	}
	| {
		event: "limoges";
		outcome: "success" | "failure";
		shouldHaveAccepted: boolean;
		reward?: {
			experience: number; score: number;
		};
		penalty?: {
			type: "health" | "money" | "time"; amount: number;
		};
		extraDamage?: ExtraDamage;
	}
	| {
		event: "petFood"; outcome: "found_by_player" | "found_by_pet" | "found_anyway" | "nothing" | "pet_failed" | "player_failed"; foodType: string; petSex: PetSex; loveChange: number; timeLostMinutes?: number;
	}
	| {
		event: "recipeShop"; outcome: "accepted"; source: SmallEventRecipeShopSource; recipe: RecipeDisplay; recipeCost: number;
	}
	| {
		event: "recipeShop"; outcome: "cannotBuy"; source: SmallEventRecipeShopSource;
	}
	| {
		event: "shop" | "epicShop"; outcome: "purchased" | "cannotBuy";
	};

export class SmallEventChoiceResultRes extends FromServerPacket {
	public static readonly wireName = "SmallEventChoiceResultRes";

	result!: SmallEventChoiceResult;

	sceneries?: Scenery[];

	/** The equipment of the player when the small event started, for the stories that tell it. */
	gear?: ShownGear;

	/** Karma won (positive) or lost (negative) by the choice: only its trend is meant to be shown. */
	karma?: number;

	/** What people think of the player after that change, sent with it; a server of before it says nothing of it. */
	karmaTier?: KarmaTier;
}
