import {
	AcceptRefusePacket,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorData,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";

export class ReactionCollectorTestAiData extends ReactionCollectorData {
	commands!: string[];

	explanation!: string;

	/**
	 * At least one of the commands acts on every player of the server
	 */
	affectsEveryone!: boolean;

	/**
	 * The commands fix the ones that just failed
	 */
	isFix!: boolean;
}

export type ReactionCollectorTestAiPacket = AcceptRefusePacket<ReactionCollectorTestAiData>;

export class ReactionCollectorTestAi extends ReactionCollector {
	constructor(private readonly suggestion: ReactionCollectorTestAiData) {
		super();
	}

	creationPacket(id: string, endTime: number, mainPacket: boolean): ReactionCollectorTestAiPacket {
		return {
			id,
			endTime,
			mainPacket,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorTestAiData, { ...this.suggestion })
		};
	}
}
