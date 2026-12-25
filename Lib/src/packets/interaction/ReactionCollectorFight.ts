import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import type { FightPlayerStats } from "../../types/FightPlayerStats";
import type { FighterAffectionEffects } from "../../types/FightAffection";

export class ReactionCollectorFightData extends ReactionCollectorData {
	playerStats!: FightPlayerStats;

	// What the affection of the player will do in the fight, absent when it does nothing
	affection?: FighterAffectionEffects;
}

export type ReactionCollectorFightPacket = AcceptRefusePacket<ReactionCollectorFightData>;

export class ReactionCollectorFight extends ReactionCollector {
	private readonly playerStats: FightPlayerStats;

	private readonly affection?: FighterAffectionEffects;

	constructor(playerStats: FightPlayerStats, affection?: FighterAffectionEffects) {
		super();
		this.playerStats = playerStats;
		this.affection = affection;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorFightPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorFightData, {
				playerStats: this.playerStats,
				...this.affection ? { affection: this.affection } : {}
			})
		};
	}
}
