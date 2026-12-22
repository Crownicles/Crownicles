import { ReactionCollectorMaskableChoicesData } from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";

/** Whether an affection of the player hides what the choices are. */
export function maskedChoices(data: ReactionCollectorMaskableChoicesData): { choicesMasked?: true } {
	return data.choicesMasked ? { choicesMasked: true } : {};
}
