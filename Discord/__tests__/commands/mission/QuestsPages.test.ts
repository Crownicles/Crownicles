import {
	describe, expect, it
} from "vitest";
import {
	buildQuestDetailsRows, getQuestDetailsDescription, getQuestsDescription
} from "../../../src/commands/mission/QuestsPages";
import { DiscordConstants } from "../../../src/DiscordConstants";
import { LANGUAGE } from "../../../../Lib/src/Language";
import {
	COLLECTION_QUEST_IDS, QUEST_IDS, QuestConstants, StepQuestId
} from "../../../../Lib/src/constants/QuestConstants";
import {
	QuestProgress, StepQuestProgress
} from "../../../../Lib/src/types/QuestProgress";

const EMBED_DESCRIPTION_MAX_LENGTH = 4096;

/**
 * Rows a message can hold besides the tabs and the button of the completed quests
 */
const MAX_DETAILS_ROWS = 3;

const seedsQuest: StepQuestProgress = {
	questId: QUEST_IDS.SEEDS,
	stepsDone: 5
};

const everyQuest: QuestProgress[] = [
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

describe("Quests page", () => {
	it("sums up a quest made of steps with its progression and its current step, without the hint", () => {
		const description = getQuestsDescription([seedsQuest], LANGUAGE.FRENCH);
		expect(description).toContain("**Les graines du jardinier** [■■■■■□□□□□] 5/10\n⏳ **Étape 6** : Planter");
		expect(description).not.toContain("familier herbivore");
	});

	it("tells the player without any ongoing quest that quests are to be discovered", () => {
		const description = getQuestsDescription([], LANGUAGE.FRENCH);
		expect(description).toContain("Vous n'avez aucune quête en cours");
		expect(description).not.toContain("boutons");
	});

	it("gives the story and the hint of a quest on its details page", () => {
		const description = getQuestDetailsDescription(seedsQuest, LANGUAGE.FRENCH);
		expect(description).toContain("Un jardinier itinérant");
		expect(description).toContain("familier herbivore");
	});

	it.each(LANGUAGE.LANGUAGES)("fits every page in an embed with every quest ongoing in %s", lng => {
		const summary = getQuestsDescription(everyQuest, lng);
		for (const description of [summary, ...everyQuest.map(quest => getQuestDetailsDescription(quest, lng))]) {
			expect(description).not.toMatch(/\{\{|\$t\(|undefined|missions\.quests/);
			expect(description.length).toBeLessThan(EMBED_DESCRIPTION_MAX_LENGTH);
		}
	});
});

describe("Buttons of the details of the quests", () => {
	it("opens each quest with its own icon, in the order of the summary", () => {
		const buttons = buildQuestDetailsRows(everyQuest, "prefix_", LANGUAGE.FRENCH).flatMap(row => row.toJSON().components);
		expect(buttons.map(button => "custom_id" in button && button.custom_id)).toEqual(everyQuest.map(quest => `prefix_questDetails_${quest.questId}`));
		expect(new Set(buttons.map(button => "emoji" in button && JSON.stringify(button.emoji))).size).toBe(everyQuest.length);
	});

	it("leaves room for the tabs and the completed quests with every quest ongoing", () => {
		const rows = buildQuestDetailsRows(everyQuest, "prefix_", LANGUAGE.FRENCH);
		expect(rows.length).toBeLessThanOrEqual(MAX_DETAILS_ROWS);
		expect(rows.every(row => row.components.length <= DiscordConstants.MAX_BUTTONS_PER_ROW)).toBe(true);
	});
});
