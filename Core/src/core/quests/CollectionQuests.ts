import Player from "../database/game/models/Player";
import {
	CollectionQuestCategoryId, QUEST_UPDATE_KINDS, QuestUpdateKind
} from "../../../../Lib/src/constants/QuestConstants";
import {
	CollectionQuestProgress
} from "../../../../Lib/src/types/QuestProgress";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";

/**
 * Change of a collection quest worth notifying the player
 */
export type CollectionQuestUpdate = {
	update: QuestUpdateKind;
	completedCategories: CollectionQuestCategoryId[];
};

function isCompletedIn(quest: CollectionQuestProgress, categoryId: CollectionQuestCategoryId): boolean {
	return quest.categories.some(category => category.categoryId === categoryId && QuestProgressUtils.isCategoryCompleted(category));
}

/**
 * How finding items changed a collection quest, given its progress before and after they were found.
 * Only the milestones are worth notifying, since a collection quest gets many items: the first item obtains the quest,
 * the last item of a category completes it, and the last item of the quest completes the quest.
 * Returns null when the items found reach none of them
 */
export function getCollectionQuestUpdate(before: CollectionQuestProgress, after: CollectionQuestProgress): CollectionQuestUpdate | null {
	const completedCategories = after.categories
		.filter(category => QuestProgressUtils.isCategoryCompleted(category) && !isCompletedIn(before, category.categoryId))
		.map(category => category.categoryId);
	if (completedCategories.length > 0 && QuestProgressUtils.isCompleted(after)) {
		return {
			update: QUEST_UPDATE_KINDS.COMPLETED,
			completedCategories
		};
	}
	if (before.found === 0 && after.found > 0) {
		return {
			update: QUEST_UPDATE_KINDS.OBTAINED,
			completedCategories
		};
	}
	return completedCategories.length > 0
		? {
			update: QUEST_UPDATE_KINDS.PROGRESSED,
			completedCategories
		}
		: null;
}

/**
 * Notification of the milestone of a collection quest reached between two of its progresses, if any
 * @param player
 * @param current - Progress shown to the player, which may already be further than the milestone
 * @param milestone - Progress before and after the discovery notified
 */
export function buildCollectionQuestPackets(
	player: Player,
	current: CollectionQuestProgress,
	milestone: {
		before: CollectionQuestProgress; after: CollectionQuestProgress;
	}
): QuestUpdatedPacket[] {
	const questUpdate = getCollectionQuestUpdate(milestone.before, milestone.after);
	return questUpdate
		? [
			makePacket(QuestUpdatedPacket, {
				keycloakId: player.keycloakId,
				quest: current,
				update: questUpdate.update,
				...questUpdate.completedCategories.length > 0 ? { completedCategories: questUpdate.completedCategories } : {}
			})
		]
		: [];
}
