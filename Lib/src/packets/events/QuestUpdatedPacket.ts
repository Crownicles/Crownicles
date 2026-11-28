import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { QuestProgress } from "../../types/QuestProgress";
import {
	CollectionQuestId, QuestCategoryId, QuestUpdateKind
} from "../../constants/QuestConstants";

/**
 * Sent when a quest progresses in a way worth notifying the player:
 * - a step quest is obtained with its first step, progresses with each new step and is completed with its last one
 * - a collection quest is obtained with its first item, progresses when one of its categories gets completed and is completed with its last item
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class QuestUpdatedPacket extends CrowniclesPacket {
	keycloakId!: string;

	quest!: QuestProgress;

	update!: QuestUpdateKind;

	/** Categories of a collection quest completed by this update */
	completedCategories?: QuestCategoryId<CollectionQuestId>[];
}
