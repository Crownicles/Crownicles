import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";

/**
 * What /respawn gives back and costs now, to choose between coming back now and resting longer
 */
export class ReactionCollectorRespawnData extends ReactionCollectorData {
	// Health given back by coming back now
	health!: number;

	maxHealth!: number;

	// When /respawn gives back the whole health, epoch milliseconds
	fullRecoveryAt!: number;

	lostScore!: number;

	// Repair bill of the equipment, and the part of it the money carried does not cover, added to the debt
	repairBill!: number;

	paidMoney!: number;

	debtAdded!: number;

	debtErased!: number;

	debt!: number;

	alterationId?: string;
}

export type ReactionCollectorRespawnPacket = AcceptRefusePacket<ReactionCollectorRespawnData>;

/**
 * Come back now (accept) or keep resting (refuse)
 */
export class ReactionCollectorRespawn extends ReactionCollector {
	private readonly data: ReactionCollectorRespawnData;

	constructor(data: ReactionCollectorRespawnData) {
		super();
		this.data = data;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorRespawnPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorRespawnData, this.data)
		};
	}
}
