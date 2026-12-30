import {
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorData,
	ReactionCollectorReaction,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";

export class ReactionCollectorAltarContributeReaction extends ReactionCollectorReaction {
	amount!: number;
}

export class ReactionCollectorAltarData extends ReactionCollectorData {
	poolAmount!: number;

	poolThreshold!: number;

	/** A grazer makes the Echo Stones vibrate: offerings weigh more in the pool */
	stonesVibrating!: boolean;
}

type AltarReaction = ReactionCollectorAltarContributeReaction | ReactionCollectorRefuseReaction;
export type ReactionCollectorAltarPacket = ReactionCollectorCreationPacket<ReactionCollectorAltarData, AltarReaction>;

export class ReactionCollectorAltar extends ReactionCollector {
	private readonly contributionAmounts: number[];

	private readonly poolAmount: number;

	private readonly poolThreshold: number;

	private readonly stonesVibrating: boolean;

	constructor(contributionAmounts: number[], pool: {
		amount: number; threshold: number;
	}, stonesVibrating: boolean) {
		super();
		this.contributionAmounts = contributionAmounts;
		this.poolAmount = pool.amount;
		this.poolThreshold = pool.threshold;
		this.stonesVibrating = stonesVibrating;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorAltarPacket {
		return {
			id,
			endTime,
			reactions: [
				...this.contributionAmounts.map(amount => this.buildReaction(ReactionCollectorAltarContributeReaction, { amount })),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorAltarData, {
				poolAmount: this.poolAmount,
				poolThreshold: this.poolThreshold,
				stonesVibrating: this.stonesVibrating
			})
		};
	}
}
