import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import type { FighterAffectionEffects } from "../../types/FightAffection";

export class ReactionCollectorJoinBoatData extends ReactionCollectorData {
	price!: number;

	energy!: {
		current: number;
		max: number;
	};

	// What the affection of the player will do in the fights of the island, absent when it does nothing
	affection?: FighterAffectionEffects;

	// Points the trip left behind earns at the very least
	guaranteedScore?: number;
}

/**
 * Energy of the player before joining the boat
 */
type JoinBoatEnergy = ReactionCollectorJoinBoatData["energy"];

export type ReactionCollectorJoinBoatPacket = AcceptRefusePacket<ReactionCollectorJoinBoatData>;

export class ReactionCollectorJoinBoat extends ReactionCollector {
	private readonly price: number;

	private readonly energy: JoinBoatEnergy;

	private readonly affection?: FighterAffectionEffects;

	private readonly guaranteedScore?: number;

	constructor(price: number, energy: JoinBoatEnergy, affection?: FighterAffectionEffects, guaranteedScore?: number) {
		super();
		this.price = price;
		this.energy = energy;
		this.affection = affection;
		this.guaranteedScore = guaranteedScore;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorJoinBoatPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorJoinBoatData, {
				price: this.price,
				energy: this.energy,
				...this.affection ? { affection: this.affection } : {},
				...this.guaranteedScore === undefined ? {} : { guaranteedScore: this.guaranteedScore }
			})
		};
	}
}
