import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import {
	CollectionQuestProgress, QuestCategoryProgress, QuestProgress, QuestStepObjective, StepQuestProgress
} from "../../../Lib/src/types/QuestProgress";
import {
	QUEST_IDS, QuestConstants, QuestStepId, StepQuestId
} from "../../../Lib/src/constants/QuestConstants";
import { QuestProgressUtils } from "../../../Lib/src/utils/QuestProgressUtils";
import { FightConstants } from "../../../Lib/src/constants/FightConstants";
import { GuildConstants } from "../../../Lib/src/constants/GuildConstants";
import { PVEConstants } from "../../../Lib/src/constants/PVEConstants";
import {
	PlantConstants, PlantId
} from "../../../Lib/src/constants/PlantConstants";
import { ExpeditionConstants } from "../../../Lib/src/constants/ExpeditionConstants";
import { VeilTalismanConstants } from "../../../Lib/src/constants/VeilTalismanConstants";
import { MissionUtils } from "./MissionUtils";
import { StringUtils } from "./StringUtils";

type QuestStepTranslation = {
	stepNumber: number;
	label: string;
	hint: string;
};

type QuestIconAndName = {
	icon: string;
	name: string;
};

type QuestCategoryIconAndLabel = {
	icon: string;
	label: string;
};

/**
 * Values interpolated in the hint of a step, read from the constants the game itself checks so the hint never drifts from the rule
 */
type QuestStepHintParams = Partial<Record<"level" | "price" | "energyPercent" | "nightStart" | "nightEnd" | "innNightHours" | "rarity", number>>;

/**
 * Requirements of the gardener before handing over the seed of a plant
 */
function getSeedStepHintParams(plantId: PlantId): QuestStepHintParams {
	return {
		level: PlantConstants.SEED_LEVEL_REQUIREMENTS[plantId],
		price: PlantConstants.SEED_COSTS[plantId],
		nightStart: PlantConstants.NIGHT_THRESHOLDS.EVENING,
		nightEnd: PlantConstants.NIGHT_THRESHOLDS.MORNING,
		innNightHours: PlantConstants.INN_NIGHT_FAVOR_HOURS,
		rarity: PlantConstants.RARE_PET_SEED_MIN_RARITY
	};
}

/**
 * Level each step of the sealed letter quest asks, read from the constants the game itself checks
 */
const SEALED_LETTER_STEP_LEVELS: Partial<Record<QuestStepId<typeof QUEST_IDS.SEALED_LETTER>, number>> = {
	winPvp: FightConstants.REQUIRED_LEVEL,
	joinGuild: GuildConstants.REQUIRED_LEVEL,
	fightIslandMonster: PVEConstants.MIN_LEVEL
};

function getSealedLetterStepHintParams(stepIndex: number): QuestStepHintParams {
	const level = SEALED_LETTER_STEP_LEVELS[QuestConstants.STEPS[QUEST_IDS.SEALED_LETTER][stepIndex]];
	return level === undefined ? {} : { level };
}

const QUEST_STEP_HINT_PARAMS: Record<StepQuestId, (stepIndex: number) => QuestStepHintParams> = {
	[QUEST_IDS.EXPEDITION_TALISMANS]: () => ({ level: ExpeditionConstants.TALISMAN_EVENT.TALISMAN_MIN_LEVEL }),
	[QUEST_IDS.SEEDS]: stepIndex => getSeedStepHintParams(QuestConstants.SEEDS_STEP_PLANTS[QuestConstants.STEPS[QUEST_IDS.SEEDS][stepIndex]]),
	[QUEST_IDS.SEALED_LETTER]: getSealedLetterStepHintParams,
	[QUEST_IDS.VEIL_TALISMAN]: () => ({
		level: VeilTalismanConstants.MIN_LEVEL,
		price: VeilTalismanConstants.SETTING_PRICE,
		energyPercent: VeilTalismanConstants.DUEL_MINIMAL_ENERGY_PERCENT
	}),
	[QUEST_IDS.SKY_NOTEBOOK]: () => ({
		nightStart: PlantConstants.NIGHT_THRESHOLDS.EVENING,
		nightEnd: PlantConstants.NIGHT_THRESHOLDS.MORNING
	})
};

/**
 * Context of the line of a category, which only shows how to progress while the category is not completed
 */
const CATEGORY_LINE_CONTEXTS = {
	COMPLETED: "completed",
	ONGOING: "ongoing"
} as const;

export abstract class QuestUtils {
	/**
	 * Icon and name of the quest
	 */
	static formatHeader(quest: QuestProgress, lng: Language): string {
		return i18n.t("commands:missions.quests.questHeader", {
			lng,
			...QuestUtils.getIconAndName(quest, lng)
		});
	}

	static getDescription(quest: QuestProgress, lng: Language): string {
		return i18n.t(`commands:missions.quests.list.${quest.questId}.description`, { lng });
	}

	/**
	 * Progression bar of the quest followed by its completed steps count, or its items found for a collection quest
	 */
	static formatProgression(quest: QuestProgress, lng: Language): string {
		const progression = QuestProgressUtils.getProgression(quest);
		return i18n.t(QuestProgressUtils.isStepQuest(quest)
			? "commands:missions.quests.progression"
			: `commands:missions.quests.list.${quest.questId}.progression`, {
			lng,
			progressionBar: MissionUtils.generateDisplayProgression(progression.count, progression.max),
			...progression
		});
	}

	/**
	 * Number, label and hint of a step of the quest, given by its index
	 */
	static getStep(quest: StepQuestProgress, stepIndex: number, lng: Language): QuestStepTranslation {
		const stepKey = `commands:missions.quests.list.${quest.questId}.steps.${QuestConstants.STEPS[quest.questId][stepIndex]}`;
		return {
			stepNumber: stepIndex + 1,
			label: i18n.t(`${stepKey}.label`, { lng }),
			hint: i18n.t(`${stepKey}.hint`, {
				lng,
				...QUEST_STEP_HINT_PARAMS[quest.questId](stepIndex)
			})
		};
	}

	/**
	 * How far the player is in a step: a line for each material to gather, or for what the step counts
	 */
	static formatObjectives(objectives: readonly QuestStepObjective[] | undefined, lng: Language): string {
		return StringUtils.joinLines((objectives ?? []).map(objective => i18n.t(
			`commands:missions.quests.objectives.${objective.materialId === undefined ? "count" : "material"}`,
			{
				lng, ...objective
			}
		)));
	}

	/**
	 * Icon and label of a category of a collection quest
	 */
	static getCategoryIconAndLabel(quest: CollectionQuestProgress, category: QuestCategoryProgress, lng: Language): QuestCategoryIconAndLabel {
		const categoryKey = QuestUtils.getCategoryKey(quest, category);
		return {
			icon: i18n.t(`${categoryKey}.icon`, { lng }),
			label: i18n.t(`${categoryKey}.label`, { lng })
		};
	}

	/**
	 * Progression of a category of a collection quest, followed while it is not completed by where to find its next items
	 * and, when it depends on a value, what it takes to find the next one
	 */
	static formatCategory(quest: CollectionQuestProgress, category: QuestCategoryProgress, lng: Language): string {
		const categoryKey = QuestUtils.getCategoryKey(quest, category);
		const isCompleted = QuestProgressUtils.isCategoryCompleted(category);
		return StringUtils.joinLines([
			i18n.t("commands:missions.quests.categoryLine", {
				lng,
				context: isCompleted ? CATEGORY_LINE_CONTEXTS.COMPLETED : CATEGORY_LINE_CONTEXTS.ONGOING,
				...QuestUtils.getCategoryIconAndLabel(quest, category, lng),
				progressionBar: MissionUtils.generateDisplayProgression(category.found, category.total),
				found: category.found,
				total: category.total
			}),
			!isCompleted && i18n.t(`${categoryKey}.hint`, { lng }),
			!isCompleted && category.nextRequirement !== undefined && i18n.t(`${categoryKey}.next`, {
				lng,
				next: category.nextRequirement
			})
		]);
	}

	/**
	 * Number and label of the step to complete next
	 */
	static formatCurrentStep(quest: StepQuestProgress, lng: Language): string {
		return i18n.t("commands:missions.quests.currentStep", {
			lng,
			...QuestUtils.getStep(quest, quest.stepsDone, lng)
		});
	}

	/**
	 * Short display of an ongoing quest among the others: its name and progression, then the step to complete next
	 */
	static formatQuestSummary(quest: QuestProgress, lng: Language): string {
		const progression = QuestProgressUtils.getProgression(quest);
		return StringUtils.joinLines([
			i18n.t("commands:missions.quests.questSummary", {
				lng,
				...QuestUtils.getIconAndName(quest, lng),
				progressionBar: MissionUtils.generateDisplayProgression(progression.count, progression.max),
				...progression
			}),
			QuestProgressUtils.isStepQuest(quest) && QuestUtils.formatCurrentStep(quest, lng)
		]);
	}

	/**
	 * Display of a quest: its name, its progression, then the step to complete next with its hint, or the progression of each category
	 */
	static formatOngoingQuest(quest: QuestProgress, lng: Language): string {
		return StringUtils.joinLines([
			QuestUtils.formatHeader(quest, lng),
			QuestUtils.formatProgression(quest, lng),
			...QuestProgressUtils.isStepQuest(quest)
				? [
					QuestUtils.formatCurrentStep(quest, lng),
					QuestUtils.getStep(quest, quest.stepsDone, lng).hint,
					QuestUtils.formatObjectives(quest.currentStepObjectives, lng)
				]
				: quest.categories.map(category => QuestUtils.formatCategory(quest, category, lng))
		]);
	}

	/**
	 * Line of a completed quest in the completed quests page
	 */
	static formatCompletedQuest(quest: QuestProgress, lng: Language): string {
		return QuestProgressUtils.isStepQuest(quest)
			? i18n.t("commands:missions.quests.completedQuest", {
				lng,
				...QuestUtils.getIconAndName(quest, lng),
				max: QuestProgressUtils.getStepCount(quest)
			})
			: i18n.t(`commands:missions.quests.list.${quest.questId}.completedQuest`, {
				lng,
				...QuestUtils.getIconAndName(quest, lng),
				max: quest.total
			});
	}

	private static getCategoryKey(quest: CollectionQuestProgress, category: QuestCategoryProgress): string {
		return `commands:missions.quests.list.${quest.questId}.categories.${category.categoryId}`;
	}

	private static getIconAndName(quest: QuestProgress, lng: Language): QuestIconAndName {
		return {
			icon: i18n.t(`commands:missions.quests.list.${quest.questId}.icon`, { lng }),
			name: i18n.t(`commands:missions.quests.list.${quest.questId}.name`, { lng })
		};
	}
}
