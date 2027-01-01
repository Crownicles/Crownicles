import { ShopConstants } from "../../../../../../Lib/src/constants/ShopConstants";
import {
	ReactionCollectorChooseDestinationData,
	ReactionCollectorChooseDestinationReaction,
	ReactionCollectorStayInCityReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorChooseDestination";
import { ReactionCollectorUseTokensData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorUseTokens";
import { ReactionCollectorReinforceSailData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import { ReactionCollectorPveFightData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorPveFight";
import {
	ReactionCollectorTokenMerchantBuyReaction, ReactionCollectorTokenMerchantData
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorTokenMerchant";
import {
	REPORT_COLLECTOR_DATA_KINDS, REPORT_COLLECTOR_REACTION_KINDS
} from "../../../../../../WsPackets/src/fromServer/collectors";
import {
	DataMapping, defineDataMapping, defineReactionMapping, ReactionMapping
} from "../CollectorMapping";

export const reportCollectorReactionMappings: ReactionMapping[] = [
	defineReactionMapping(ReactionCollectorChooseDestinationReaction, REPORT_COLLECTOR_REACTION_KINDS.DESTINATION, reaction => ({
		mapId: reaction.mapId,
		mapTypeId: reaction.mapTypeId,
		...reaction.tripDuration === undefined ? {} : { tripDurationMinutes: reaction.tripDuration },
		biomes: [...reaction.biomes],
		...reaction.allowsExpeditions === undefined ? {} : { allowsExpeditions: reaction.allowsExpeditions }
	})),
	defineReactionMapping(ReactionCollectorStayInCityReaction, REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY, () => ({})),
	defineReactionMapping(ReactionCollectorTokenMerchantBuyReaction, REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY, reaction => ({
		amount: reaction.amount
	}))
];

export const reportCollectorDataMappings: DataMapping[] = [
	defineDataMapping(
		ReactionCollectorChooseDestinationData, REPORT_COLLECTOR_DATA_KINDS.DESTINATION, () => ({})
	),
	defineDataMapping(ReactionCollectorUseTokensData, REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS, data => ({
		cost: data.cost,
		playerTokens: data.playerTokens
	})),
	defineDataMapping(ReactionCollectorTokenMerchantData, REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT, data => ({
		pricePerToken: data.pricePerToken,
		playerMoney: data.playerMoney,
		playerTokens: data.playerTokens,
		amounts: data.amounts,
		maxDaily: ShopConstants.MAX_DAILY_TOKEN_BUYOUTS,
		maxWeekly: ShopConstants.MAX_WEEKLY_TOKEN_BUYOUTS
	})),
	defineDataMapping(ReactionCollectorReinforceSailData, REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL, data => ({
		damage: data.damage,
		materials: data.materials.map(material => ({ ...material }))
	})),
	defineDataMapping(ReactionCollectorPveFightData, REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT, data => ({
		monster: { ...data.monster },
		mapId: data.mapId
	}))
];
