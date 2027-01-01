import {
	ReactionCollectorDrinkData,
	ReactionCollectorDrinkReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import {
	DRINK_DATA_KINDS, DRINK_REACTION_KINDS
} from "../../../../../../WsPackets/src/fromServer/collectors";
import {
	DataMapping, defineDataMapping, defineReactionMapping, ReactionMapping
} from "../CollectorMapping";

export const drinkReactionMappings: ReactionMapping[] = [
	defineReactionMapping(ReactionCollectorDrinkReaction, DRINK_REACTION_KINDS.POTION, reaction => ({
		potion: reaction.potion,
		...reaction.cure ? { cure: reaction.cure } : {}
	}))
];

export const drinkDataMappings: DataMapping[] = [defineDataMapping(ReactionCollectorDrinkData, DRINK_DATA_KINDS.COLLECTOR, () => ({}))];
