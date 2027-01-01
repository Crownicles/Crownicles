import { QuestProgress as LibQuestProgress } from "../../../../Lib/src/types/QuestProgress";
import { QuestConstants } from "../../../../Lib/src/constants/QuestConstants";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";
import { QUEST_STEP_HINT_PARAMS } from "../../../../Lib/src/utils/QuestHintUtils";
import { QuestProgress } from "../../../../WsPackets/src/objects/Quest";

/** The steps and the values their hints quote travel with the quest: the app keeps no list of its own. */
export function questProgress(quest: LibQuestProgress): QuestProgress {
	if (!QuestProgressUtils.isStepQuest(quest)) {
		return {
			kind: "collection",
			questId: quest.questId,
			found: quest.found,
			total: quest.total,
			categories: quest.categories.map(category => ({ ...category }))
		};
	}
	const steps = QuestConstants.STEPS[quest.questId];
	return {
		kind: "steps",
		questId: quest.questId,
		steps: [...steps],
		stepsDone: quest.stepsDone,
		...quest.currentStepObjectives ? { currentStepObjectives: quest.currentStepObjectives.map(objective => ({ ...objective })) } : {},
		hintValues: quest.stepsDone < steps.length ? { ...QUEST_STEP_HINT_PARAMS[quest.questId](quest.stepsDone) } : {}
	};
}
