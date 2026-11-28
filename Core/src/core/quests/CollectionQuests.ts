import Player from "../database/game/models/Player";
import {
	CollectionQuestId, QUEST_UPDATE_KINDS, QuestCategoryId, QuestUpdateKind
} from "../../../../Lib/src/constants/QuestConstants";
import { CollectionQuestProgress } from "../../../../Lib/src/types/QuestProgress";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";

/**
 * Number of items just found in each category of a collection quest
 */
export type QuestCategoryCounts = Partial<Record<QuestCategoryId<CollectionQuestId>, number>>;

/**
 * Change of a collection quest worth notifying the player
 */
export type CollectionQuestUpdate = {
	update: QuestUpdateKind;
	completedCategories: QuestCategoryId<CollectionQuestId>[];
};

/**
 * How finding items changed a collection quest, given its progress once they are found.
 * Only the milestones are worth notifying, since a collection quest gets many items: the first item obtains the quest,
 * the last item of a category completes it, and the last item of the quest completes the quest.
 * Returns null when the items found reach none of them
 */
export function getCollectionQuestUpdate(quest: CollectionQuestProgress, newlyFound: QuestCategoryCounts): CollectionQuestUpdate | null {
	const newlyFoundCount = quest.categories.reduce((sum, category) => sum + (newlyFound[category.categoryId] ?? 0), 0);
	const completedCategories = quest.categories
		.filter(category => QuestProgressUtils.isCategoryCompleted(category) && category.found - (newlyFound[category.categoryId] ?? 0) < category.total)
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
 * Tell the player that items they just found made a collection quest reach a milestone
 */
export function notifyCollectionQuestProgress(params: {
	response: CrowniclesPacket[];
	player: Player;
	quest: CollectionQuestProgress;
	newlyFound: QuestCategoryCounts;
}): void {
	const questUpdate = getCollectionQuestUpdate(params.quest, params.newlyFound);
	if (!questUpdate) {
		return;
	}
	params.response.push(makePacket(QuestUpdatedPacket, {
		keycloakId: params.player.keycloakId,
		quest: params.quest,
		update: questUpdate.update,
		...questUpdate.completedCategories.length > 0 ? { completedCategories: questUpdate.completedCategories } : {}
	}));
}
