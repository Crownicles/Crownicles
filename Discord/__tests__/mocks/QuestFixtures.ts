import {
	COLLECTION_QUEST_IDS, QuestConstants, StepQuestId
} from "../../../Lib/src/constants/QuestConstants";
import { QuestProgress } from "../../../Lib/src/types/QuestProgress";

/**
 * Every quest of the game, just obtained
 */
export const everyQuest: QuestProgress[] = [
	...(Object.keys(QuestConstants.STEPS) as StepQuestId[]).map(questId => ({
		questId, stepsDone: 1
	})),
	...COLLECTION_QUEST_IDS.map(questId => ({
		questId,
		found: 1,
		total: 70,
		categories: QuestConstants.CATEGORIES[questId].map(categoryId => ({
			categoryId, found: 0, total: 10
		}))
	}))
];
