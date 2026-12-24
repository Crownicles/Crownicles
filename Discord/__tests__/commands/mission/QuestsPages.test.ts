import {
	describe, expect, it
} from "vitest";
import {
	buildQuestSections, getQuestDetailsDescription, getQuestsDescription
} from "../../../src/commands/mission/QuestsPages";
import { DiscordConstants } from "../../../src/DiscordConstants";
import {
	LANGUAGE, Language
} from "../../../../Lib/src/Language";
import {
	COLLECTION_QUEST_IDS, QUEST_IDS, QuestConstants, StepQuestId
} from "../../../../Lib/src/constants/QuestConstants";
import {
	QuestProgress, StepQuestProgress
} from "../../../../Lib/src/types/QuestProgress";

/**
 * Characters a message made of components can hold
 */
const MESSAGE_MAX_LENGTH = 4000;

/**
 * Components of the quests page besides its quests: the container, its title and introduction, the tabs and the button of the completed quests
 */
const OTHER_COMPONENTS_COUNT = 9;

/**
 * Components each quest takes: its section, its text and its button
 */
const COMPONENTS_PER_QUEST = 3;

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

function getSections(quests: QuestProgress[], lng: Language): {
	text: string;
	customId: string;
}[] {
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

	it("does not exceed the components of a message with every quest ongoing", () => {
		expect(OTHER_COMPONENTS_COUNT + everyQuest.length * COMPONENTS_PER_QUEST).toBeLessThanOrEqual(DiscordConstants.MAX_MESSAGE_COMPONENTS);
	});
});
