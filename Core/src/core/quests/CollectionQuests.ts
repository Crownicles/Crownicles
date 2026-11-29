import Player from "../database/game/models/Player";
import {
	CollectionQuestCategoryId, QUEST_UPDATE_KINDS, QuestUpdateKind
} from "../../../../Lib/src/constants/QuestConstants";
import {
	CollectionQuestProgress, QuestCategoryProgress
} from "../../../../Lib/src/types/QuestProgress";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";

/**
 * Number of items just found in each category of a collection quest
 */
export type QuestCategoryCounts = Partial<Record<CollectionQuestCategoryId, number>>;

/**
 * Change of a collection quest worth notifying the player
 */
export type CollectionQuestUpdate = {
	update: QuestUpdateKind;
	completedCategories: CollectionQuestCategoryId[];
};

function countNewlyFound(newlyFound: QuestCategoryCounts, category: QuestCategoryProgress): number {
	return newlyFound[category.categoryId] ?? 0;
}

/**
 * How finding items changed a collection quest, given its progress once they are found.
 * Only the milestones are worth notifying, since a collection quest gets many items: the first item obtains the quest,
 * the last item of a category completes it, and the last item of the quest completes the quest.
 * Returns null when the items found reach none of them
 */
export function getCollectionQuestUpdate(quest: CollectionQuestProgress, newlyFound: QuestCategoryCounts): CollectionQuestUpdate | null {
	const newlyFoundCount = quest.categories.reduce((sum, category) => sum + countNewlyFound(newlyFound, category), 0);
	const completedCategories = quest.categories
		.filter(category => QuestProgressUtils.isCategoryCompleted(category) && category.found - countNewlyFound(newlyFound, category) < category.total)
		.map(category => category.categoryId);
	if (completedCategories.length > 0 && QuestProgressUtils.isCompleted(quest)) {
		return {
			update: QUEST_UPDATE_KINDS.COMPLETED,
			completedCategories
		};
	}
	if (newlyFoundCount > 0 && QuestProgressUtils.countFound(quest) === newlyFoundCount) {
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
 * Notification of the milestone of a collection quest reached by the items just found, if any
 */
export function buildCollectionQuestPackets(player: Player, quest: CollectionQuestProgress, newlyFound: QuestCategoryCounts): QuestUpdatedPacket[] {
	const questUpdate = getCollectionQuestUpdate(quest, newlyFound);
	return questUpdate
		? [
			makePacket(QuestUpdatedPacket, {
				keycloakId: player.keycloakId,
				quest,
				update: questUpdate.update,
				...questUpdate.completedCategories.length > 0 ? { completedCategories: questUpdate.completedCategories } : {}
			})
		]
		: [];
}
