import {
	maskedChoicesData,
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorMaskableChoicesData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";
import type { FighterAffectionEffects } from "../../types/FightAffection";

export type EventChoiceEffects = {
	choicesMasked?: boolean;
	randomChoice?: boolean;
	randomDestination?: boolean;
	fleesFight?: boolean;
	fight?: FighterAffectionEffects;
};

export class ReactionCollectorBigEventPossibilityReaction extends ReactionCollectorReaction {
	name!: string;
}

export class ReactionCollectorBigEventData extends ReactionCollectorMaskableChoicesData {
	eventId!: number;

	warnings?: Omit<EventChoiceEffects, "choicesMasked">;

	/**
	 * Key of the intro variant to show instead of the usual intro, left by the outcome the player got the last time
	 */
	introVariant?: string;
}

export type ReactionCollectorBigEventPacket = ReactionCollectorCreationPacket<
	ReactionCollectorBigEventData,
	ReactionCollectorBigEventPossibilityReaction
>;

export class ReactionCollectorBigEvent extends ReactionCollector {
	private readonly eventId: number;

	private readonly reactions: ReactionCollectorBigEventPossibilityReaction[];

	private readonly introVariant?: string;

	private readonly effects: EventChoiceEffects;

	constructor(eventId: number, reactions: ReactionCollectorBigEventPossibilityReaction[], introVariant?: string, effects: EventChoiceEffects = {}) {
		super();
		this.eventId = eventId;
		this.reactions = reactions;
		this.introVariant = introVariant;
		this.effects = effects;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorBigEventPacket {
		const {
			choicesMasked, ...warnings
		} = this.effects;
		const reactions = [];
		for (const reaction of this.reactions) {
			reactions.push(this.buildReaction(ReactionCollectorBigEventPossibilityReaction, reaction));
		}

		return {
			id,
			endTime,
			reactions,
			data: this.buildData(ReactionCollectorBigEventData, {
				eventId: this.eventId,
				...this.introVariant ? { introVariant: this.introVariant } : {},
				...maskedChoicesData(Boolean(choicesMasked)),
				...Object.keys(warnings).length ? { warnings } : {}
			})
		};
	}
}
