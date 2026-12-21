import {
	COLLECTION_QUEST_IDS, CollectionQuestId, QuestConstants, QuestId
} from "../constants/QuestConstants";
import {
	QuestCategoryProgress, QuestProgress, StepQuestProgress
} from "../types/QuestProgress";

export abstract class QuestProgressUtils {
	static isCollectionQuestId(questId: QuestId): questId is CollectionQuestId {
		return (COLLECTION_QUEST_IDS as readonly QuestId[]).includes(questId);
	}

	static isStepQuest(quest: QuestProgress): quest is StepQuestProgress {
		return !QuestProgressUtils.isCollectionQuestId(quest.questId);
	}

	static getStepCount(quest: StepQuestProgress): number {
		return QuestConstants.STEPS[quest.questId].length;
	}

	static isCategoryCompleted(category: QuestCategoryProgress): boolean {
		return category.found >= category.total;
	}

	/**
	 * A quest is obtained with its first progress: its first step, or the first item found in one of its categories
	 */
	static isObtained(quest: QuestProgress): boolean {
		return QuestProgressUtils.isStepQuest(quest) ? quest.stepsDone > 0 : quest.found > 0;
	}

	/**
	 * A quest is completed with its last step, or once every category is completed
	 */
	static isCompleted(quest: QuestProgress): boolean {
		return QuestProgressUtils.isStepQuest(quest)
			? quest.stepsDone >= QuestProgressUtils.getStepCount(quest)
			: quest.categories.every(QuestProgressUtils.isCategoryCompleted);
	}
}
