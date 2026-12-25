import {
	describe, expect, it
} from "vitest";
import {
	buildQuestSections, getQuestDetailsDescription, getQuestsDescription
} from "../../../src/commands/mission/QuestsPages";
import {
	LANGUAGE, Language
} from "../../../../Lib/src/Language";
import { QUEST_IDS } from "../../../../Lib/src/constants/QuestConstants";
import {
	QuestProgress, StepQuestProgress
} from "../../../../Lib/src/types/QuestProgress";
import { everyQuest } from "../../mocks/QuestFixtures";

/**
 * Characters a message made of components can hold
 */
const MESSAGE_MAX_LENGTH = 4000;

const seedsQuest: StepQuestProgress = {
	questId: QUEST_IDS.SEEDS,
	stepsDone: 5
};

type DisplayedSection = {
	text: string;
	customId: string;
};

function getSections(quests: QuestProgress[], lng: Language): DisplayedSection[] {
	return buildQuestSections(quests, "prefix_", lng).map(section => {
		const {
			components, accessory
		} = section.toJSON();
		return {
			text: components[0].content,
			customId: "custom_id" in accessory ? accessory.custom_id : ""
		};
	});
}

describe("Quests page", () => {
	it("sums up a quest made of steps with its progression and its current step, without the hint", () => {
		const [{ text }] = getSections([seedsQuest], LANGUAGE.FRENCH);
		expect(text).toContain("**Les graines du jardinier** [■■■■■□□□□□] 5/10\n⏳ **Étape 6** : Planter");
		expect(text).not.toContain("familier herbivore");
	});

	it("faces each quest with the button opening its details", () => {
		expect(getSections(everyQuest, LANGUAGE.FRENCH).map(section => section.customId))
			.toEqual(everyQuest.map(quest => `prefix_questDetails_${quest.questId}`));
	});

	it("tells the player without any ongoing quest that quests are to be discovered", () => {
		const noQuest = "Vous n'avez aucune quête en cours";
		expect(getQuestsDescription([], LANGUAGE.FRENCH)).toContain(noQuest);
		expect(getQuestsDescription([seedsQuest], LANGUAGE.FRENCH)).not.toContain(noQuest);
	});

	it("gives the story and the hint of a quest on its details page", () => {
		const description = getQuestDetailsDescription(seedsQuest, LANGUAGE.FRENCH);
		expect(description).toContain("Un jardinier itinérant");
		expect(description).toContain("familier herbivore");
	});

	it.each(LANGUAGE.LANGUAGES)("fits every page in a message with every quest ongoing in %s", lng => {
		const summary = [getQuestsDescription(everyQuest, lng), ...getSections(everyQuest, lng).map(section => section.text)].join("");
		for (const text of [summary, ...everyQuest.map(quest => getQuestDetailsDescription(quest, lng))]) {
			expect(text).not.toMatch(/\{\{|\$t\(|undefined|missions\.quests/);
			expect(text.length).toBeLessThan(MESSAGE_MAX_LENGTH);
		}
	});
});
