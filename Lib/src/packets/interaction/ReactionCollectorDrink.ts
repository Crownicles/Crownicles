import {
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorData,
	ReactionCollectorReaction,
	ReactionCollectorRefuseReaction
} from "./ReactionCollectorPacket";
import { SupportItemDetails } from "../../types/SupportItemDetails";

export class ReactionCollectorDrinkData extends ReactionCollectorData {}

export class ReactionCollectorDrinkReaction extends ReactionCollectorReaction {
	potion!: SupportItemDetails;

	cure?: {
		affectionId: string;
		remainingAffectionId?: string;
		doses: 1 | 2;
	};
}

type DrinkReaction = ReactionCollectorDrinkReaction | ReactionCollectorRefuseReaction;
export type ReactionCollectorDrinkPacket = ReactionCollectorCreationPacket<
	ReactionCollectorDrinkData,
	DrinkReaction
>;

export class ReactionCollectorDrink extends ReactionCollector {
	constructor(private readonly choices: ReactionCollectorDrinkReaction[]) {
		super();
	}

	creationPacket(id: string, endTime: number): ReactionCollectorDrinkPacket {
		return {
			id,
			endTime,
			reactions: [
				...this.choices.map(choice => this.buildReaction(ReactionCollectorDrinkReaction, choice)),
				this.buildReaction(ReactionCollectorRefuseReaction, {})
			],
			data: this.buildData(ReactionCollectorDrinkData, {})
		};
	}
}
