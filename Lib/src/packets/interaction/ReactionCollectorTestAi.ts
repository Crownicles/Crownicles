import {
	AcceptRefuseReaction,
	ReactionCollector,
	ReactionCollectorAcceptReaction,
	ReactionCollectorCreationPacket,
	ReactionCollectorData,
	ReactionCollectorReaction,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import {
	TestAiConstants, TestAiOrigin
} from "../../constants/TestAiConstants";

export class ReactionCollectorTestAiData extends ReactionCollectorData {
	commands!: string[];

	explanation!: string;

	/**
	 * At least one of the commands acts on every player of the server
	 */
	affectsEveryone!: boolean;

	origin!: TestAiOrigin;

	/**
	 * What this suggestion cost, and what the player can still spend this month, in dollars
	 */
	cost!: number;

	remainingBudget!: number;
}

/**
 * The player finds the suggestion bad and asks Opus for another one
 */
export class ReactionCollectorTestAiAskOpusReaction extends ReactionCollectorReaction {
}

export type ReactionCollectorTestAiPacket = ReactionCollectorCreationPacket<
	ReactionCollectorTestAiData,
	AcceptRefuseReaction | ReactionCollectorTestAiAskOpusReaction
>;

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
				this.buildReaction(ReactionCollectorRefuseReaction, {}),
				...this.suggestion.origin === TestAiConstants.ORIGINS.OPUS ? [] : [this.buildReaction(ReactionCollectorTestAiAskOpusReaction, {})]
			],
			data: this.buildData(ReactionCollectorTestAiData, { ...this.suggestion })
		};
	}
}
