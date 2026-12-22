import {
	AcceptRefusePacket, ReactionCollector, ReactionCollectorAcceptReaction, ReactionCollectorData, ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";

type ArenaVeteranDuelOffer = {
	monsterId: string;
	monsterLevel: number;
	energy: {
		current: number;
		max: number;
	};
};

export class ReactionCollectorArenaVeteranDuelData extends ReactionCollectorData implements ArenaVeteranDuelOffer {
	monsterId!: string;

	monsterLevel!: number;

	energy!: ArenaVeteranDuelOffer["energy"];
}

export type ReactionCollectorArenaVeteranDuelPacket = AcceptRefusePacket<ReactionCollectorArenaVeteranDuelData>;

/**
 * Offer of Brann to face his rival in a duel, with the energy the player has left
 */
export class ReactionCollectorArenaVeteranDuel extends ReactionCollector {
	private readonly offer: ArenaVeteranDuelOffer;

	constructor(offer: ArenaVeteranDuelOffer) {
		super();
		this.offer = offer;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorArenaVeteranDuelPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorArenaVeteranDuelData, this.offer)
		};
	}
}
