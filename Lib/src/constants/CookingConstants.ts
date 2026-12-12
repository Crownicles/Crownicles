import { PlantId } from "./PlantConstants";
import { CrowniclesIcons } from "../CrowniclesIcons";
import { MaterialRarity } from "../types/MaterialRarity";

/**
 * Cooking recipe types — each maps to a specific base plant
 */
export enum RecipeType {
	POTION_HEALTH = "POTION_HEALTH",
	POTION_ENERGY = "POTION_ENERGY",
	POTION_TIME_SPEEDUP = "POTION_TIME_SPEEDUP",
	POTION_DEFENSE = "POTION_DEFENSE",
	POTION_ATTACK = "POTION_ATTACK",
	POTION_SPEED = "POTION_SPEED",
	PETFOOD_SALAD = "PETFOOD_SALAD",
	PETFOOD_CANDY = "PETFOOD_CANDY",
	PETFOOD_MEAT = "PETFOOD_MEAT",
	PETFOOD_ULTIMATE = "PETFOOD_ULTIMATE",
	MATERIAL_CRAFT = "MATERIAL_CRAFT",

	// The remedies curing the affections, one recipe type each since each has its own base plant
	REMEDY_HERBAL_TEA = "REMEDY_HERBAL_TEA",
	REMEDY_MOON_INFUSION = "REMEDY_MOON_INFUSION",
	REMEDY_FIERY_BROTH = "REMEDY_FIERY_BROTH",
	REMEDY_STEW = "REMEDY_STEW",
	REMEDY_POULTICE = "REMEDY_POULTICE",
	REMEDY_CRYSTAL_OINTMENT = "REMEDY_CRYSTAL_OINTMENT"
}

/**
 * Maps each RecipeType to its base plant
 */
export const RECIPE_TYPE_BASE_PLANT: Record<RecipeType, PlantId> = {
	[RecipeType.POTION_HEALTH]: PlantId.COMMON_HERB,
	[RecipeType.POTION_ENERGY]: PlantId.GOLDEN_CLOVER,
	[RecipeType.POTION_TIME_SPEEDUP]: PlantId.LUNAR_MOSS,
	[RecipeType.POTION_DEFENSE]: PlantId.IRON_ROOT,
	[RecipeType.POTION_ATTACK]: PlantId.NIGHT_MUSHROOM,
	[RecipeType.POTION_SPEED]: PlantId.VENOMOUS_LEAF,
	[RecipeType.PETFOOD_SALAD]: PlantId.COMMON_HERB,
	[RecipeType.PETFOOD_CANDY]: PlantId.GOLDEN_CLOVER,
	[RecipeType.PETFOOD_MEAT]: PlantId.MEAT_PLANT,
	[RecipeType.PETFOOD_ULTIMATE]: PlantId.ANCIENT_TREE,
	[RecipeType.MATERIAL_CRAFT]: PlantId.CRYSTAL_FLOWER,
	[RecipeType.REMEDY_HERBAL_TEA]: PlantId.COMMON_HERB,
	[RecipeType.REMEDY_MOON_INFUSION]: PlantId.LUNAR_MOSS,
	[RecipeType.REMEDY_FIERY_BROTH]: PlantId.FIRE_BULB,
	[RecipeType.REMEDY_STEW]: PlantId.MEAT_PLANT,
	[RecipeType.REMEDY_POULTICE]: PlantId.VENOMOUS_LEAF,
	[RecipeType.REMEDY_CRYSTAL_OINTMENT]: PlantId.CRYSTAL_FLOWER
};

export enum RecipeDiscoverySource {
	DEFAULT = "DEFAULT",
	ISLAND_BOSS = "ISLAND_BOSS",
	CAMPAIGN_MILESTONE = "CAMPAIGN_MILESTONE",
	PLAYER_LEVEL_MILESTONE = "PLAYER_LEVEL_MILESTONE",
	GASPARD_JO = "GASPARD_JO",
	FARMER = "FARMER",
	COOKING_LEVEL = "COOKING_LEVEL",
	WITCH = "WITCH",

	// No way to learn the recipe yet: the sources of the remedy recipes come with the reorganisation of the recipes for the next island
	NOT_YET_LEARNABLE = "NOT_YET_LEARNABLE"
}

export const CookingOutputType = {
	POTION: "potion",
	PET_FOOD: "petFood",
	MATERIAL: "material"
} as const;

export type CookingOutputTypeValue = typeof CookingOutputType[keyof typeof CookingOutputType];

export const SECRET_RECIPE_PLACEHOLDER = "???" as const;

/**
 * Maps each RecipeType to its display emoji (based on output nature)
 */
export const RECIPE_TYPE_OUTPUT_EMOJI: Record<RecipeType, string> = {
	[RecipeType.POTION_HEALTH]: CrowniclesIcons.unitValues.health,
	[RecipeType.POTION_ENERGY]: CrowniclesIcons.unitValues.energy,
	[RecipeType.POTION_TIME_SPEEDUP]: CrowniclesIcons.unitValues.timeGain,
	[RecipeType.POTION_DEFENSE]: CrowniclesIcons.unitValues.defense,
	[RecipeType.POTION_ATTACK]: CrowniclesIcons.unitValues.attack,
	[RecipeType.POTION_SPEED]: CrowniclesIcons.unitValues.speed,
	[RecipeType.PETFOOD_SALAD]: CrowniclesIcons.foods.herbivorousFood,
	[RecipeType.PETFOOD_CANDY]: CrowniclesIcons.foods.commonFood,
	[RecipeType.PETFOOD_MEAT]: CrowniclesIcons.foods.carnivorousFood,
	[RecipeType.PETFOOD_ULTIMATE]: CrowniclesIcons.foods.ultimateFood,
	[RecipeType.MATERIAL_CRAFT]: CrowniclesIcons.defaultMaterial,
	[RecipeType.REMEDY_HERBAL_TEA]: CrowniclesIcons.cookingRecipeTypes.REMEDY_HERBAL_TEA,
	[RecipeType.REMEDY_MOON_INFUSION]: CrowniclesIcons.cookingRecipeTypes.REMEDY_MOON_INFUSION,
	[RecipeType.REMEDY_FIERY_BROTH]: CrowniclesIcons.cookingRecipeTypes.REMEDY_FIERY_BROTH,
	[RecipeType.REMEDY_STEW]: CrowniclesIcons.cookingRecipeTypes.REMEDY_STEW,
	[RecipeType.REMEDY_POULTICE]: CrowniclesIcons.cookingRecipeTypes.REMEDY_POULTICE,
	[RecipeType.REMEDY_CRYSTAL_OINTMENT]: CrowniclesIcons.cookingRecipeTypes.REMEDY_CRYSTAL_OINTMENT
};

export interface CookingGradeDefinition {
	id: string;
	minLevel: number;
	maxLevel: number;
	failureRate: number;
	secretRecipeRate: number;
	maxRecipeLevelWithoutPenalty: number;
	materialSaveChance: number;
	woodSaveChance: number;
	bonusOutputChance: number;
}

export const COOKING_GRADES: readonly CookingGradeDefinition[] = [
	{
		id: "kitchenHelper",
		minLevel: 0,
		maxLevel: 10,
		failureRate: 0.10,
		secretRecipeRate: 0.20,
		maxRecipeLevelWithoutPenalty: 2,
		materialSaveChance: 0,
		woodSaveChance: 0,
		bonusOutputChance: 0
	},
	{
		id: "scullion",
		minLevel: 11,
		maxLevel: 20,
		failureRate: 0.08,
		secretRecipeRate: 0.10,
		maxRecipeLevelWithoutPenalty: 3,
		materialSaveChance: 0.02,
		woodSaveChance: 0.01,
		bonusOutputChance: 0.01
	},
	{
		id: "cook",
		minLevel: 21,
		maxLevel: 30,
		failureRate: 0.07,
		secretRecipeRate: 0.10,
		maxRecipeLevelWithoutPenalty: 4,
		materialSaveChance: 0.05,
		woodSaveChance: 0.02,
		bonusOutputChance: 0.02
	},
	{
		id: "roaster",
		minLevel: 31,
		maxLevel: 40,
		failureRate: 0.06,
		secretRecipeRate: 0.05,
		maxRecipeLevelWithoutPenalty: 5,
		materialSaveChance: 0.08,
		woodSaveChance: 0.04,
		bonusOutputChance: 0.03
	},
	{
		id: "saucier",
		minLevel: 41,
		maxLevel: 50,
		failureRate: 0.05,
		secretRecipeRate: 0.05,
		maxRecipeLevelWithoutPenalty: 5,
		materialSaveChance: 0.11,
		woodSaveChance: 0.06,
		bonusOutputChance: 0.04
	},
	{
		id: "steward",
		minLevel: 51,
		maxLevel: 60,
		failureRate: 0.04,
		secretRecipeRate: 0.05,
		maxRecipeLevelWithoutPenalty: 6,
		materialSaveChance: 0.14,
		woodSaveChance: 0.08,
		bonusOutputChance: 0.05
	},
	{
		id: "tableChef",
		minLevel: 61,
		maxLevel: 70,
		failureRate: 0.03,
		secretRecipeRate: 0.05,
		maxRecipeLevelWithoutPenalty: 7,
		materialSaveChance: 0.17,
		woodSaveChance: 0.10,
		bonusOutputChance: 0.06
	},
	{
		id: "stoveChef",
		minLevel: 71,
		maxLevel: 80,
		failureRate: 0.02,
		secretRecipeRate: 0.05,
		maxRecipeLevelWithoutPenalty: 7,
		materialSaveChance: 0.20,
		woodSaveChance: 0.12,
		bonusOutputChance: 0.07
	},
	{
		id: "kitchenMaster",
		minLevel: 81,
		maxLevel: 90,
		failureRate: 0.015,
		secretRecipeRate: 0.05,
		maxRecipeLevelWithoutPenalty: 8,
		materialSaveChance: 0.22,
		woodSaveChance: 0.13,
		bonusOutputChance: 0.08
	},
	{
		id: "royalGrandChef",
		minLevel: 91,
		maxLevel: Infinity,
		failureRate: 0.01,
		secretRecipeRate: 0.005,
		maxRecipeLevelWithoutPenalty: 8,
		materialSaveChance: 0.25,
		woodSaveChance: 0.15,
		bonusOutputChance: 0.10
	}
] as const;

/**
 * Get the cooking grade for a given cooking level
 */
export function getCookingGrade(cookingLevel: number): CookingGradeDefinition {
	for (const grade of COOKING_GRADES) {
		if (cookingLevel >= grade.minLevel && cookingLevel <= grade.maxLevel) {
			return grade;
		}
	}
	return COOKING_GRADES[COOKING_GRADES.length - 1];
}

/**
 * Lowest cooking level whose grade prepares recipes of the given level without penalty, used to unlock
 * the cooking level recipes. Null when no grade reaches that recipe level.
 */
export function getMinCookingLevelForRecipeLevel(recipeLevel: number): number | null {
	return COOKING_GRADES.find(grade => grade.maxRecipeLevelWithoutPenalty >= recipeLevel)?.minLevel ?? null;
}

/**
 * XP per plant used in cooking (based on growth time)
 */
export const PLANT_COOKING_XP: Record<PlantId, number> = {
	[PlantId.COMMON_HERB]: 40,
	[PlantId.GOLDEN_CLOVER]: 120,
	[PlantId.LUNAR_MOSS]: 160,
	[PlantId.IRON_ROOT]: 360,
	[PlantId.NIGHT_MUSHROOM]: 560,
	[PlantId.VENOMOUS_LEAF]: 800,
	[PlantId.FIRE_BULB]: 1120,
	[PlantId.MEAT_PLANT]: 1440,
	[PlantId.CRYSTAL_FLOWER]: 1840,
	[PlantId.ANCIENT_TREE]: 2320
};

/**
 * XP per material rarity (MaterialRarity enum: COMMON=1, UNCOMMON=2, RARE=3)
 */
export const MATERIAL_RARITY_COOKING_XP: Record<MaterialRarity, number> = {
	[MaterialRarity.COMMON]: 60,
	[MaterialRarity.UNCOMMON]: 160,
	[MaterialRarity.RARE]: 320
};

export const CookingXpConstants = {
	PLANT_WEIGHT: 0.8,
	MATERIAL_WEIGHT: 0.2,
	FAILURE_XP_PER_LEVEL: 60
} as const;

/**
 * Additional failure rate added per recipe level above the grade's max level without penalty.
 * Formula: failureRate + FAILURE_RATE_PER_EXTRA_LEVEL * (recipeLevel - maxRecipeLevelWithoutPenalty)
 */
export const FAILURE_RATE_PER_EXTRA_LEVEL = 0.15;

/**
 * If the recipe level exceeds the grade's max by this amount or more, no XP is gained
 */
export const NO_XP_LEVEL_THRESHOLD = 3;

/**
 * Cooking level granting the master chef badge
 */
export const MASTER_CHEF_BADGE_COOKING_LEVEL = 100;

/**
 * Specialties are recipes a master chef keeps at hand until removing them: they are offered one at a time on
 * a dedicated station, besides the rotating ones, each furnace re-roll moving to the next one. One specialty
 * is unlocked on reaching the second highest grade, one on reaching the highest grade and the last one with
 * the master chef badge.
 */
const SPECIALTY_UNLOCK_COOKING_LEVELS: readonly number[] = [
	COOKING_GRADES[COOKING_GRADES.length - 2].minLevel,
	COOKING_GRADES[COOKING_GRADES.length - 1].minLevel,
	MASTER_CHEF_BADGE_COOKING_LEVEL
];

export const CookingSpecialtyConstants = {
	UNLOCK_COOKING_LEVELS: SPECIALTY_UNLOCK_COOKING_LEVELS,
	MAX_SPECIALTIES: SPECIALTY_UNLOCK_COOKING_LEVELS.length
} as const;

/**
 * Number of specialties a cook of the given level can keep
 */
export function getCookingSpecialtiesLimit(cookingLevel: number): number {
	return CookingSpecialtyConstants.UNLOCK_COOKING_LEVELS.filter(unlockLevel => cookingLevel >= unlockLevel).length;
}

export function hasUnlockedCookingSpecialties(cookingLevel: number): boolean {
	return getCookingSpecialtiesLimit(cookingLevel) > 0;
}

/**
 * Cooking level unlocking the next specialty, null once every specialty is unlocked
 */
export function getNextCookingSpecialtyUnlockLevel(cookingLevel: number): number | null {
	return CookingSpecialtyConstants.UNLOCK_COOKING_LEVELS.find(unlockLevel => cookingLevel < unlockLevel) ?? null;
}

/**
 * Time potions a player can successfully cook during a week: once the limit is reached, no time potion
 * can be cooked until the weekly reset
 */
export const TIME_POTION_WEEKLY_CRAFT_LIMIT = 30;

/**
 * The time potions left this week are only shown to the player once this many or fewer remain
 */
export const TIME_POTION_WEEKLY_LIMIT_DISPLAY_THRESHOLD = 10;

/**
 * Chance of receiving a consolation no-effect potion when a craft fails
 */
export const FAILED_CRAFT_CONSOLATION_CHANCE = 0.3;

/**
 * Min and max rarity of consolation potions given on failed crafts (inclusive)
 */
export const FAILED_CRAFT_CONSOLATION_MIN_RARITY = 1;
export const FAILED_CRAFT_CONSOLATION_MAX_RARITY = 4;

/**
 * Slot configurations for the furnace
 */
export interface SlotConfig {
	minLevel: number;
	maxLevel: number;
	eligibleTypes: readonly RecipeType[];
	potionsOnly: boolean;
}

/**
 * The remedies are potions: every station cooking potions offers them, within its level range
 */
const REMEDY_TYPES = [
	RecipeType.REMEDY_HERBAL_TEA,
	RecipeType.REMEDY_MOON_INFUSION,
	RecipeType.REMEDY_FIERY_BROTH,
	RecipeType.REMEDY_STEW,
	RecipeType.REMEDY_POULTICE,
	RecipeType.REMEDY_CRYSTAL_OINTMENT
] as const;

const POTION_TYPES_ONLY = [
	RecipeType.POTION_HEALTH,
	RecipeType.POTION_ENERGY,
	RecipeType.POTION_TIME_SPEEDUP,
	RecipeType.POTION_DEFENSE,
	RecipeType.POTION_ATTACK,
	RecipeType.POTION_SPEED,
	...REMEDY_TYPES
] as const;

const ALL_TYPES_EXCEPT_ULTIMATE = [
	...POTION_TYPES_ONLY,
	RecipeType.PETFOOD_SALAD,
	RecipeType.PETFOOD_CANDY,
	RecipeType.PETFOOD_MEAT
] as const;

const ALL_TYPES = [
	...ALL_TYPES_EXCEPT_ULTIMATE,
	RecipeType.PETFOOD_ULTIMATE
] as const;

const MATERIAL_TYPES_ONLY = [RecipeType.MATERIAL_CRAFT] as const;

const ALL_TYPES_WITH_MATERIALS = [
	...ALL_TYPES,
	RecipeType.MATERIAL_CRAFT
] as const;

export const SLOT_CONFIGS: readonly SlotConfig[] = [
	{
		minLevel: 1,
		maxLevel: 3,
		eligibleTypes: ALL_TYPES_EXCEPT_ULTIMATE,
		potionsOnly: false
	},
	{
		minLevel: 1,
		maxLevel: 5,
		eligibleTypes: ALL_TYPES,
		potionsOnly: false
	},
	{
		minLevel: 1,
		maxLevel: 8,
		eligibleTypes: MATERIAL_TYPES_ONLY,
		potionsOnly: false
	},
	{
		minLevel: 3,
		maxLevel: 8,
		eligibleTypes: POTION_TYPES_ONLY,
		potionsOnly: true
	},
	{
		minLevel: 4,
		maxLevel: 8,
		eligibleTypes: ALL_TYPES_WITH_MATERIALS,
		potionsOnly: false
	}
] as const;

/**
 * Index of the station dedicated to the specialties, right after the rotating stations
 */
export const SPECIALTY_SLOT_INDEX = SLOT_CONFIGS.length;

/**
 * Whether the furnace station can offer the recipe (level range and recipe types of the station)
 */
export function isRecipeEligibleForSlot(recipe: {
	level: number;
	recipeType: RecipeType;
}, slotIndex: number): boolean {
	const config = SLOT_CONFIGS[slotIndex];
	return config !== undefined
		&& recipe.level >= config.minLevel
		&& recipe.level <= config.maxLevel
		&& config.eligibleTypes.includes(recipe.recipeType);
}

/**
 * Per-slot seed offsets added to the day seed before the deterministic shuffle,
 * so each cooking slot gets an independent recipe permutation on a given day.
 * Values are distinct large primes (and 0 for the first slot) to keep the
 * resulting per-slot seeds decorrelated and avoid accidental rotation overlap.
 */
export const SLOT_SEED_OFFSETS = [
	0,
	7919,
	15881,
	23857,
	31847
] as const;

/**
 * Minimum number of recipes at or below the player's grade level that should be guaranteed across all slots
 */
export const MIN_GUARANTEED_PLAYER_LEVEL_RECIPES = 2;

/**
 * Player levels granting the n-th `PLAYER_LEVEL_MILESTONE` recipe (recipes ordered by level).
 * Must hold exactly as many entries as there are recipes of that source.
 */
export const PLAYER_LEVEL_RECIPE_MILESTONES: readonly number[] = [
	10,
	20,
	30,
	40,
	50,
	60,
	70,
	80,
	90,
	100
];

/**
 * Number of completed campaign missions granting the n-th `CAMPAIGN_MILESTONE` recipe
 * (recipes ordered by level). Must hold exactly as many entries as there are recipes of that source.
 */
export const CAMPAIGN_RECIPE_MILESTONES: readonly number[] = [
	15,
	30,
	45,
	60,
	75,
	90,
	105,
	120,
	135,
	149
];

/**
 * Gaspard Jo recipe costs by grade index (0-9)
 */
export const GASPARD_JO_RECIPE_COSTS = [
	15,
	50,
	100,
	200,
	350,
	500,
	750,
	1000,
	1250,
	1500
] as const;

/**
 * Farmer recipe costs (progressive, fewer than Gaspard Jo)
 */
export const FARMER_RECIPE_COSTS = [
	15,
	50,
	100,
	250,
	500,
	750,
	1000
] as const;
