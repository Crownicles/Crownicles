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
}

export type ReactionCollectorTestAiPacket = AcceptRefusePacket<ReactionCollectorTestAiData>;

export class ReactionCollectorTestAi extends ReactionCollector {
	constructor(private readonly suggestion: ReactionCollectorTestAiData) {
		super();
	}

	creationPacket(id: string, endTime: number): ReactionCollectorTestAiPacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorAcceptReaction, {}),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorTestAiData, { ...this.suggestion })
		};
	}
}
