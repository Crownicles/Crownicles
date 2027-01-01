import {
	ReactionCollectorDataKind, ReactionCollectorReactionKind
} from "../ReactionCollectorProtocol";
import { MonsterStats } from "../../../objects/Fight";
import { MaterialQuantity } from "../../../objects/MaterialQuantity";
import { ExpeditionLocationType } from "../../pet/PetRes";

declare module "../ReactionCollectorProtocol" {
	interface ReactionCollectorDataPayloads {
		reportDestination: Record<string, never>;
		reportUseTokens: {
			cost: number;
			playerTokens: number;
		};
		reportTokenMerchant: {
			pricePerToken: number;
			playerMoney: number;
			playerTokens: number;
			amounts: number[];

			/** How many tokens the merchant sells to a player in a day and in a week. */
			maxDaily?: number;
			maxWeekly?: number;
		};
		reportReinforceSail: {

			/** What slows the boat down: each damage has its own story. */
			damage: string;
			materials: MaterialQuantity[];
		};
		reportPveFight: {
			monster: MonsterStats;
			mapId: number;
		};
	}

	interface ReactionCollectorReactionPayloads {
		reportDestination: {
			mapId: number;
			mapTypeId: string;
			tripDurationMinutes?: number;

			/** Biomes of the destination, which the pet can explore in expedition once there, where expeditions are allowed. */
			biomes: readonly ExpeditionLocationType[];

			/** False on the PVE island; a server of before this field does not tell. */
			allowsExpeditions?: boolean;
		};
		reportStayInCity: Record<string, never>;
		reportTokenMerchantBuy: {
			amount: number;
		};
	}
}

/** Collectors that move the player through the report's adventure flow. */
export const REPORT_COLLECTOR_DATA_KINDS = {
	DESTINATION: "reportDestination",
	USE_TOKENS: "reportUseTokens",
	TOKEN_MERCHANT: "reportTokenMerchant",
	REINFORCE_SAIL: "reportReinforceSail",
	PVE_FIGHT: "reportPveFight"
} as const satisfies Record<string, ReactionCollectorDataKind>;

export const REPORT_COLLECTOR_REACTION_KINDS = {
	DESTINATION: "reportDestination",
	STAY_IN_CITY: "reportStayInCity",
	TOKEN_MERCHANT_BUY: "reportTokenMerchantBuy"
} as const satisfies Record<string, ReactionCollectorReactionKind>;
