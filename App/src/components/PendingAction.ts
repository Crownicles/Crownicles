import { NotificationFeedbackType } from "expo-haptics";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import { GENERIC_REACTION_KINDS } from "ws-packets/src/fromServer/collectors";
import { Haptics } from "@/src/design/Haptics";
import {
	Sound, Sounds
} from "@/src/audio/Sounds";
import { SilentAnswer } from "@/src/store/useReportShortcut";

/** A report-side action the player triggers, and whether Core is still answering it. */
export type PendingAction = {
	pending: boolean; onPress: () => void;
};

export function acceptAnswer(collector: ReactionCollectorCreation): SilentAnswer | null {
	const reactionIndex = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.ACCEPT);
	return reactionIndex >= 0
		? {
			collectorId: collector.id, reactionIndex
		}
		: null;
}

export function celebrate(sound: Sound = "success"): void {
	Haptics.notification(NotificationFeedbackType.Success);
	Sounds.play(sound);
}
