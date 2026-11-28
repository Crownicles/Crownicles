import fs from "node:fs";
import path from "node:path";
import {
	describe, expect, it
} from "vitest";
import {
	CollectionQuestId, QUEST_IDS, QuestConstants, StepQuestId
} from "../../../Lib/src/constants/QuestConstants";

type QuestTranslations = {
	name?: string;
	icon?: string;
	description?: string;
	steps?: Record<string, {
		label?: string;
		hint?: string;
	}>;
	progression_one?: string;
	progression_other?: string;
	completedQuest?: string;
	completedValue?: string;
	categoryCompleted?: string;
	categories?: Record<string, {
		label?: string;
		icon?: string;
		hint?: string;
		next?: string;
	}>;
};

const frenchCommands = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../Lang/fr/commands.json"), "utf8")) as {
	missions: { quests: { list: Record<string, QuestTranslations> } };
};
const questsTranslations = frenchCommands.missions.quests.list;

describe("Quest translations", () => {
	for (const questId of Object.values(QUEST_IDS)) {
		it(`translates the name, icon and description of the ${questId} quest`, () => {
			const quest = questsTranslations[questId];
			expect(quest?.name).toBeTruthy();
			expect(quest?.icon).toMatch(/^\{emote:[\w.]+\}$/);
			expect(quest?.description).toBeTruthy();
		});
	}

	for (const questId of Object.keys(QuestConstants.STEPS) as StepQuestId[]) {
		it(`translates the label and hint of every step of the ${questId} quest`, () => {
			const quest = questsTranslations[questId];
			const expectedSteps: readonly string[] = QuestConstants.STEPS[questId];
			expect(Object.keys(quest?.steps ?? {})).toEqual(expectedSteps);
			for (const step of expectedSteps) {
				expect(quest!.steps![step].label).toBeTruthy();
				expect(quest!.steps![step].hint).toBeTruthy();
			}
		});
	}

	for (const questId of Object.keys(QuestConstants.CATEGORIES) as CollectionQuestId[]) {
		it(`translates the progression, the completion and the label, icon and hint of every category of the ${questId} quest`, () => {
			const quest = questsTranslations[questId];
			expect(quest?.progression_one).toContain("{{progressionBar}}");
			expect(quest?.progression_other).toContain("{{progressionBar}}");
			expect(quest?.completedQuest).toContain("{{max}}");
			expect(quest?.completedValue).toBeTruthy();
			expect(quest?.categoryCompleted).toContain("{{label}}");
			const expectedCategories: readonly string[] = QuestConstants.CATEGORIES[questId];
			expect(Object.keys(quest?.categories ?? {})).toEqual(expectedCategories);
			for (const category of Object.values(quest!.categories!)) {
				expect(category.label).toBeTruthy();
				expect(category.icon).toMatch(/^\{emote:[\w.]+\}$/);
				expect(category.hint).toBeTruthy();
				expect(category.next ?? "{{next}}").toContain("{{next");
			}
		});
	}

	it("has no translation for an undeclared quest", () => {
		expect(Object.keys(questsTranslations)).toEqual(Object.values(QUEST_IDS));
	});
});
