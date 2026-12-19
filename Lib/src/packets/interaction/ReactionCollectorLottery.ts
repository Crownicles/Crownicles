import {
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";

export class ReactionCollectorLotteryEasyReaction extends ReactionCollectorReaction {

}

export class ReactionCollectorLotteryMediumReaction extends ReactionCollectorReaction {

}

export class ReactionCollectorLotteryHardReaction extends ReactionCollectorReaction {

}

export class ReactionCollectorLotteryData extends ReactionCollectorMaskableChoicesData {

}

type LotteryReaction = ReactionCollectorLotteryEasyReaction | ReactionCollectorLotteryMediumReaction | ReactionCollectorLotteryHardReaction;
export type ReactionCollectorLotteryPacket = ReactionCollectorCreationPacket<
	ReactionCollectorLotteryData,
	LotteryReaction
>;

export class ReactionCollectorLottery extends ReactionCollector {
	private readonly choicesMasked: boolean;

	constructor(choicesMasked = false) {
		super();
		this.choicesMasked = choicesMasked;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorLotteryPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorLotteryEasyReaction, {}),
				this.buildReaction(ReactionCollectorLotteryMediumReaction, {}),
				this.buildReaction(ReactionCollectorLotteryHardReaction, {})
			],
			data: this.buildData(ReactionCollectorLotteryData, maskedChoicesData(this.choicesMasked))
		};
	}
}
