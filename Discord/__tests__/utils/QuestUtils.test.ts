import {
	describe, expect, it
} from "vitest";
import { QuestUtils } from "../../src/utils/QuestUtils";
import { LANGUAGE } from "../../../Lib/src/Language";
import {
	COOKING_RECIPES_QUEST_SOURCES, QUEST_IDS, QuestConstants, StepQuestId
} from "../../../Lib/src/constants/QuestConstants";
import { RecipeDiscoverySource } from "../../../Lib/src/constants/CookingConstants";
import {
	CollectionQuestProgress, QuestCategoryProgress
} from "../../../Lib/src/types/QuestProgress";
import {
	PlantConstants, PlantId
} from "../../../Lib/src/constants/PlantConstants";
import { ExpeditionConstants } from "../../../Lib/src/constants/ExpeditionConstants";
import { VeilTalismanConstants } from "../../../Lib/src/constants/VeilTalismanConstants";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";

const STEP_QUEST_IDS = Object.keys(QuestConstants.STEPS) as StepQuestId[];

function getHint(questId: StepQuestId, stepId: string): string {
	const stepIndex = (QuestConstants.STEPS[questId] as readonly string[]).indexOf(stepId);
	return QuestUtils.getStep({
		questId,
		stepsDone: stepIndex
	}, stepIndex, LANGUAGE.FRENCH).hint;
}

describe("Quest step hints (fr)", () => {
	it("resolves every interpolation of every hint", () => {
		for (const questId of STEP_QUEST_IDS) {
			for (const stepId of QuestConstants.STEPS[questId]) {
				expect(getHint(questId, stepId)).not.toMatch(/\{\{|\$t\(|undefined/);
			}
		}
	});

	it("gives the level required by Velanna for the anchor talisman", () => {
		expect(getHint(QUEST_IDS.EXPEDITION_TALISMANS, "anchorTalisman"))
			.toContain(`Niveau ${ExpeditionConstants.TALISMAN_EVENT.TALISMAN_MIN_LEVEL} minimum`);
	});

	it("gives the level, inn night duration and night hours the gardener requires for the lunar moss", () => {
		const hint = getHint(QUEST_IDS.SEEDS, "lunarMoss");
		expect(hint).toContain(`Niveau ${PlantConstants.SEED_LEVEL_REQUIREMENTS[PlantId.LUNAR_MOSS]} minimum`);
		expect(hint).toContain(`moins de ${PlantConstants.INN_NIGHT_FAVOR_HOURS} h`);
		expect(hint).toContain(`${PlantConstants.NIGHT_THRESHOLDS.EVENING} h – ${PlantConstants.NIGHT_THRESHOLDS.MORNING} h`);
	});

	it("gives the night hours of the sky notebook observations", () => {
		const hints = QuestConstants.STEPS[QUEST_IDS.SKY_NOTEBOOK].map(stepId => getHint(QUEST_IDS.SKY_NOTEBOOK, stepId));
		const nightHours = `${PlantConstants.NIGHT_THRESHOLDS.EVENING} h`;

		expect(hints.filter(hint => hint.includes(nightHours))).not.toHaveLength(0);
		expect(hints.filter(hint => hint.includes(nightHours))
			.every(hint => hint.includes(`${PlantConstants.NIGHT_THRESHOLDS.MORNING} h`))).toBe(true);
	});

	it("gives the level Brann asks and the price of the royal blacksmith", () => {
		expect(getHint(QUEST_IDS.VEIL_TALISMAN, "arenaFights")).toContain(`Niveau ${VeilTalismanConstants.MIN_LEVEL} minimum`);
		expect(getHint(QUEST_IDS.VEIL_TALISMAN, "royalSetting")).toContain(new Intl.NumberFormat(LANGUAGE.FRENCH).format(VeilTalismanConstants.SETTING_PRICE));
	});

	it("shows how far the player is in the current step, when it is counted", () => {
		const quest = {
			questId: QUEST_IDS.VEIL_TALISMAN, stepsDone: 1
		};
		const uncounted = QuestUtils.formatOngoingQuest(quest, LANGUAGE.FRENCH);
		const counted = QuestUtils.formatOngoingQuest({
			...quest, currentStepObjectives: [
				{
					done: 9, required: 15
				},
				{
					materialId: 75, done: 2, required: 4
				}
			]
		}, LANGUAGE.FRENCH);
		expect(counted.startsWith(`${uncounted}\n`)).toBe(true);
		expect(counted.split("\n").slice(-2)).toEqual([
			"• Avancement : **9/15**",
			`• ${CrowniclesIcons.materials[75]} Maille de soie : **2/4**`
		]);
	});

	it("gives the price of the paid seeds", () => {
		const price = new Intl.NumberFormat(LANGUAGE.FRENCH).format(PlantConstants.SEED_COSTS[PlantId.CRYSTAL_FLOWER]);
		expect(getHint(QUEST_IDS.SEEDS, "crystalFlower")).toContain(price);
	});
});

/**
 * Sources whose next recipe does not depend on a value: the witch teaches a recipe with each potion, each island boss with its first defeat
 */
const SOURCES_WITHOUT_REQUIREMENT: readonly RecipeDiscoverySource[] = [RecipeDiscoverySource.WITCH, RecipeDiscoverySource.ISLAND_BOSS];

/**
 * Cooking recipes quest whose every source holds 10 recipes, the next one asking for a value when the source depends on one
 */
function recipesQuest(categories: Partial<Record<RecipeDiscoverySource, Partial<QuestCategoryProgress>>> = {}): CollectionQuestProgress {
	const lines = COOKING_RECIPES_QUEST_SOURCES.map(categoryId => ({
		categoryId,
		found: 0,
		total: 10,
		...SOURCES_WITHOUT_REQUIREMENT.includes(categoryId) ? {} : { nextRequirement: 1000 },
		...categories[categoryId]
	}));
	return {
		questId: QUEST_IDS.COOKING_RECIPES,
		found: lines.reduce((sum, category) => sum + category.found, 0),
		total: lines.reduce((sum, category) => sum + category.total, 0),
		categories: lines
	};
}

describe("Collection quests display", () => {
	it("counts the items found among every category", () => {
		expect(QuestUtils.formatProgression(recipesQuest({ [RecipeDiscoverySource.WITCH]: { found: 1 } }), LANGUAGE.FRENCH))
			.toContain("1 recette découverte sur 70");
		expect(QuestUtils.formatProgression(recipesQuest({
			[RecipeDiscoverySource.WITCH]: { found: 1 },
			[RecipeDiscoverySource.FARMER]: { found: 2 }
		}), LANGUAGE.FRENCH)).toContain("[□□□□□□□□□□] 3 recettes découvertes sur 70");
	});

	it("tells where to look for an incomplete category and what its next item takes", () => {
		const quest = recipesQuest({
			[RecipeDiscoverySource.COOKING_LEVEL]: {
				found: 4,
				nextRequirement: 61
			}
		});
		expect(QuestUtils.formatCategory(quest, quest.categories[2], LANGUAGE.FRENCH).split("\n")).toEqual([
			"⏳ 👨‍🍳 **Niveau de cuisine** [■■■■□□□□□□] 4/10",
			"• Cuisiner au fourneau de votre demeure pour gagner de l'expérience de cuisine",
			"• Prochaine recette au **niveau de cuisine 61**"
		]);
	});

	it("gives the price of the next recipe of a merchant", () => {
		const quest = recipesQuest({ [RecipeDiscoverySource.FARMER]: { nextRequirement: 1500 } });
		expect(QuestUtils.formatCategory(quest, quest.categories[4], LANGUAGE.FRENCH).split("\n")[3])
			.toBe(`• Prochaine recette : **${new Intl.NumberFormat(LANGUAGE.FRENCH).format(1500)}** 💰, à avoir sur vous`);
	});

	it("only tells where to look when the next item of a category does not depend on a value", () => {
		const quest = recipesQuest();
		expect(QuestUtils.formatCategory(quest, quest.categories[6], LANGUAGE.FRENCH).split("\n")).toEqual([
			"⏳ 🏝️ **Boss finaux des îles** [□□□□□□□□□□] 0/10",
			"• Vaincre les boss finaux des îles : chacun vous enseigne une recette, une seule fois"
		]);
	});

	it("shows a completed category on a single line", () => {
		const quest = recipesQuest({
			[RecipeDiscoverySource.FARMER]: {
				found: 10,
				nextRequirement: undefined
			}
		});
		expect(QuestUtils.formatCategory(quest, quest.categories[4], LANGUAGE.FRENCH))
			.toBe("✅ 🧑‍🌾 **Fermière** [■■■■■■■■■■] 10/10");
	});

	it("lists every category of an ongoing quest under its progression", () => {
		const lines = QuestUtils.formatOngoingQuest(recipesQuest(), LANGUAGE.FRENCH).split("\n");
		expect(lines[0]).toBe("🔥 **Les recettes du royaume**");
		expect(lines.filter(line => line.startsWith("⏳"))).toHaveLength(COOKING_RECIPES_QUEST_SOURCES.length);
	});

	it("sums the items of a completed quest", () => {
		expect(QuestUtils.formatCompletedQuest(recipesQuest(), LANGUAGE.FRENCH))
			.toBe("🔥 **Les recettes du royaume** — 🏆 70/70 recettes");
	});

	it.each(LANGUAGE.LANGUAGES)("resolves every interpolation of the categories and fits an embed field in %s", lng => {
		const ongoingQuest = QuestUtils.formatOngoingQuest(recipesQuest(), lng);
		expect(ongoingQuest).not.toMatch(/\{\{|\$t\(|undefined|missions\.quests/);
		expect(ongoingQuest.length).toBeLessThan(2048);
	});
});
