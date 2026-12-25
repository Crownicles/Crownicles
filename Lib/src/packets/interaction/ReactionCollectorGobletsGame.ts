import {
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";
import { SmallEventGobletsGameStrategy } from "../smallEvents/SmallEventGobletsGamePacket";


export abstract class ReactionCollectorGobletsGameReaction extends ReactionCollectorReaction {
	id?: string;

	strategy?: SmallEventGobletsGameStrategy;
}

/**
 * Metal goblet - Classic strategy
 */
export class ReactionCollectorGobletsGameMetalReaction extends ReactionCollectorGobletsGameReaction {
	id? = "metal";

	strategy? = SmallEventGobletsGameStrategy.CLASSIC;
}

/**
 * Biggest goblet - Safe strategy
 */
export class ReactionCollectorGobletsGameBiggestReaction extends ReactionCollectorGobletsGameReaction {
	id? = "biggest";

	strategy? = SmallEventGobletsGameStrategy.SAFE;
}

/**
 * Sparkling goblet - Risky strategy
 */
export class ReactionCollectorGobletsGameSparklingReaction extends ReactionCollectorGobletsGameReaction {
	id? = "sparkling";

	strategy? = SmallEventGobletsGameStrategy.RISKY;
}

/**
 * Cracked goblet - Gambler strategy
 */
export class ReactionCollectorGobletsGameCrackedReaction extends ReactionCollectorGobletsGameReaction {
	id? = "cracked";

	strategy? = SmallEventGobletsGameStrategy.GAMBLER;
}

export class ReactionCollectorGobletsGameData extends ReactionCollectorMaskableChoicesData {

}

type GobletsGameReaction =
	| ReactionCollectorGobletsGameMetalReaction
	| ReactionCollectorGobletsGameBiggestReaction
	| ReactionCollectorGobletsGameSparklingReaction
	| ReactionCollectorGobletsGameCrackedReaction;

export type ReactionCollectorGobletsGamePacket = ReactionCollectorCreationPacket<
	ReactionCollectorGobletsGameData,
	GobletsGameReaction
>;

export class ReactionCollectorGobletsGame extends ReactionCollector {
	private readonly choicesMasked: boolean;

	constructor(choicesMasked = false) {
		super();
		this.choicesMasked = choicesMasked;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorGobletsGamePacket {
		return {
			id,
			endTime,
			reactions: [
				this.buildReaction(ReactionCollectorGobletsGameMetalReaction, {}),
				this.buildReaction(ReactionCollectorGobletsGameBiggestReaction, {}),
				this.buildReaction(ReactionCollectorGobletsGameSparklingReaction, {}),
				this.buildReaction(ReactionCollectorGobletsGameCrackedReaction, {})
			],
			data: this.buildData(ReactionCollectorGobletsGameData, maskedChoicesData(this.choicesMasked))
		};
	}
}
