import {
	AcceptRefusePacket, ReactionCollector, ReactionCollectorAcceptReaction, ReactionCollectorData, ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import { FighterAffectionEffects } from "../../types/FightAffection";

type ArenaVeteranDuelOffer = {
	monsterId: string;
	monsterLevel: number;
	energy: {
		current: number;
		max: number;
	};

	/** Affection the player fights the duel with, whatever their own */
	affection: FighterAffectionEffects;

	/** Whether the player already met Brann since the duel is due: the veil and the rival are then not introduced again */
	rivalIntroduced: boolean;

	/** Whether the player is already wounded in the adventure: the rival then does not have to wound them */
	alreadyWounded: boolean;
};

export class ReactionCollectorArenaVeteranDuelData extends ReactionCollectorData implements ArenaVeteranDuelOffer {
	monsterId!: string;

	monsterLevel!: number;

	energy!: ArenaVeteranDuelOffer["energy"];

	affection!: FighterAffectionEffects;

	rivalIntroduced!: boolean;

	alreadyWounded!: boolean;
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
