import {
	AcceptRefusePacket,
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";


/**
 * The question of Limoges is what its masked choices hide
 */
export class ReactionCollectorLimogesData extends ReactionCollectorMaskableChoicesData {
	questionId!: string;
}

export type ReactionCollectorLimogesPacket = AcceptRefusePacket<ReactionCollectorLimogesData>;

export class ReactionCollectorLimoges extends ReactionCollector {
	private readonly questionId: string;

	private readonly choicesMasked: boolean;

	constructor(questionId: string, choicesMasked = false) {
		super();
		this.questionId = questionId;
		this.choicesMasked = choicesMasked;
	}

	creationPacket(id: string, endTime: number, mainPacket = true): ReactionCollectorLimogesPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorLimogesData, {
				questionId: this.questionId,
				...maskedChoicesData(this.choicesMasked)
			}),
			mainPacket
		};
	}
}
