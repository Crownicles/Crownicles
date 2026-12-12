import {
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";

export class ReactionCollectorWitchReaction extends ReactionCollectorReaction {
	id!: string;
}

export class ReactionCollectorWitchData extends ReactionCollectorMaskableChoicesData {

}

export type ReactionCollectorWitchPacket = ReactionCollectorCreationPacket<
	ReactionCollectorWitchData,
	ReactionCollectorWitchReaction
>;

export class ReactionCollectorWitch extends ReactionCollector {
	private readonly ingredients: ReactionCollectorWitchReaction[];

	private readonly choicesMasked: boolean;

	constructor(ingredients: ReactionCollectorWitchReaction[], choicesMasked = false) {
		super();
		this.ingredients = ingredients;
		this.choicesMasked = choicesMasked;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorWitchPacket {
		const reactions = [];
		for (const ingredient of this.ingredients) {
			reactions.push(this.buildReaction(ReactionCollectorWitchReaction, ingredient));
		}

		return {
			id,
			endTime,
			reactions,
			data: this.buildData(ReactionCollectorWitchData, maskedChoicesData(this.choicesMasked))
		};
	}
}
