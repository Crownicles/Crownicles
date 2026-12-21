import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";

export class ReactionCollectorGoToPVEIslandData extends ReactionCollectorData {
	price!: number;

	energy!: {
		current: number;
		max: number;
	};

	// Affection whose fear keeps the player from boarding: only refusing is offered, and nothing is paid
	fearAffectionId?: string;
}

export type ReactionCollectorGoToPVEIslandPacket = AcceptRefusePacket<ReactionCollectorGoToPVEIslandData>;

export class ReactionCollectorGoToPVEIsland extends ReactionCollector {
	private readonly price: number;

	private readonly currentEnergy: number;

	private readonly maxEnergy: number;

	private readonly fearAffectionId?: string;

	constructor(price: number, currentEnergy: number, maxEnergy: number, fearAffectionId?: string) {
		super();
		this.price = price;
		this.currentEnergy = currentEnergy;
		this.maxEnergy = maxEnergy;
		this.fearAffectionId = fearAffectionId;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorGoToPVEIslandPacket {
		return {
			id,
			endTime,
			reactions: [
				...this.fearAffectionId ? [] : [this.buildReaction(ReactionCollectorAcceptReaction, {})],
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorGoToPVEIslandData, {
				price: this.price,
				energy: {
					current: this.currentEnergy,
					max: this.maxEnergy
				},
				...this.fearAffectionId ? { fearAffectionId: this.fearAffectionId } : {}
			})
		};
	}
}
