import {
	QUEST_IDS, QuestConstants, QuestStepId, StepQuestId
} from "../constants/QuestConstants";
import { FightConstants } from "../constants/FightConstants";
import { GuildConstants } from "../constants/GuildConstants";
import { PVEConstants } from "../constants/PVEConstants";
import {
	PlantConstants, PlantId
} from "../constants/PlantConstants";
import { ExpeditionConstants } from "../constants/ExpeditionConstants";
import { VeilTalismanConstants } from "../constants/VeilTalismanConstants";

/**
 * Values interpolated in the hint of a step, read from the constants the game itself checks so the hint never drifts from the rule
 */
export type QuestStepHintParams = Partial<Record<"level" | "price" | "energyPercent" | "nightStart" | "nightEnd" | "innNightHours" | "rarity", number>>;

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

/**
 * Values each quest quotes in the hint of the step at the given index
 */
export const QUEST_STEP_HINT_PARAMS: Record<StepQuestId, (stepIndex: number) => QuestStepHintParams> = {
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
