import { ReactionCollectorData } from "./ReactionCollectorPacket";
import { ItemWithDetails } from "../../types/ItemWithDetails";
import { KarmaPriceReaction } from "../../constants/KarmaConstants";

export class ReactionCollectorAnyShopSmallEventData extends ReactionCollectorData {
	item!: ItemWithDetails;

	price!: number;

	/**
	 * How the merchant changed the price for what they heard of the player, if they did
	 */
	karmaReaction?: KarmaPriceReaction;
}
