import { FighterAffection } from "../../../objects/Fight";
import {
	ReactionCollectorDataKind, ReactionCollectorReactionKind
} from "../ReactionCollectorProtocol";

declare module "../ReactionCollectorProtocol" {
	interface ReactionCollectorDataPayloads {
		bigEvent: {
			eventId: number;

			/** Replaces the usual introduction, after what the player did the last time. */
			introVariant?: string;

			/** The affection of the player hides what the choices are: only their emojis are shown. */
			choicesMasked?: boolean;

			/** What the affection of the player may do to the choice. */
			warnings?: {
				randomChoice?: boolean;
				randomDestination?: boolean;
				fleesFight?: boolean;
				fight?: FighterAffection;
			};
		};
	}

	interface ReactionCollectorReactionPayloads {
		bigEventPossibility: {
			name: string;
		};
	}
}

export const BIG_EVENT_DATA_KINDS = {
	COLLECTOR: "bigEvent"
} as const satisfies Record<string, ReactionCollectorDataKind>;

export const BIG_EVENT_REACTION_KINDS = {
	POSSIBILITY: "bigEventPossibility"
} as const satisfies Record<string, ReactionCollectorReactionKind>;

export const BIG_EVENT_END_POSSIBILITY_ID = "end" as const;
