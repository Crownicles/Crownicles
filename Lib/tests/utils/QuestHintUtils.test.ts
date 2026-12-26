import {
	describe, expect, it
} from "vitest";
import {
	readFileSync
} from "node:fs";
import { join } from "node:path";
import {
	QUEST_IDS, QuestConstants, StepQuestId
} from "../../src/constants/QuestConstants";
import { QUEST_STEP_HINT_PARAMS } from "../../src/utils/QuestHintUtils";

type StepTexts = Record<string, { hint?: string }>;
const quests = JSON.parse(readFileSync(join(__dirname, "../../../Lang/fr/commands.json"), "utf8")).missions.quests.list as Record<string, { steps: StepTexts }>;

function quotedValues(text: string): string[] {
	return [...text.matchAll(/\{\{\s*(\w+)/gu)].map(match => match[1]);
}

describe("QUEST_STEP_HINT_PARAMS", () => {
	it.each(Object.keys(QUEST_STEP_HINT_PARAMS) as StepQuestId[])("gives every value the hints of %s quote", questId => {
		QuestConstants.STEPS[questId].forEach((stepId, index) => {
			const hint = quests[questId].steps[stepId].hint ?? "";
			expect(Object.keys(QUEST_STEP_HINT_PARAMS[questId](index))).toEqual(expect.arrayContaining(quotedValues(hint)));
		});
	});

	it("only asks a level for the steps of the sealed letter that have one", () => {
		const params = QuestConstants.STEPS[QUEST_IDS.SEALED_LETTER].map((_step, index) => QUEST_STEP_HINT_PARAMS[QUEST_IDS.SEALED_LETTER](index));
		expect(params.filter(({ level }) => level !== undefined)).toHaveLength(3);
		expect(params).toContainEqual({});
	});
});
