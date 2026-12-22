import { PlantId } from "./PlantConstants";
import { RecipeDiscoverySource } from "./CookingConstants";

export const QUEST_IDS = {
	EXPEDITION_TALISMANS: "expeditionTalismans",
	SEEDS: "seeds",
	SEALED_LETTER: "sealedLetter",
	COOKING_RECIPES: "cookingRecipes",
	VEIL_TALISMAN: "veilTalisman",
	SKY_NOTEBOOK: "skyNotebook"
} as const;

export type QuestId = typeof QUEST_IDS[keyof typeof QUEST_IDS];

/**
 * Quests made of categories progressing side by side, each counting the items found among the ones it holds
 */
export const COLLECTION_QUEST_IDS = [QUEST_IDS.COOKING_RECIPES] as const;

export type CollectionQuestId = typeof COLLECTION_QUEST_IDS[number];

/**
 * Quests made of ordered steps, completing a step implying the previous ones are completed
 */
export type StepQuestId = Exclude<QuestId, CollectionQuestId>;

/**
 * How an update changes a quest: the quest is obtained with its first progress, then progresses until it is completed
 */
export const QUEST_UPDATE_KINDS = {
	OBTAINED: "obtained",
	PROGRESSED: "progressed",
	COMPLETED: "completed"
} as const;

export type QuestUpdateKind = typeof QUEST_UPDATE_KINDS[keyof typeof QUEST_UPDATE_KINDS];

/**
 * Every way of learning a cooking recipe the player does not know from the start
 */
export type CookingRecipesQuestSource = Exclude<RecipeDiscoverySource, RecipeDiscoverySource.DEFAULT>;

/**
 * Place of each source of recipes in the cooking recipes quest, which displays them in this order.
 * Typed on every source: a new source of recipes does not compile until it gets its place in the quest
 */
const COOKING_RECIPES_QUEST_SOURCE_PLACES: Readonly<Record<CookingRecipesQuestSource, number>> = {
	[RecipeDiscoverySource.PLAYER_LEVEL_MILESTONE]: 1,
	[RecipeDiscoverySource.CAMPAIGN_MILESTONE]: 2,
	[RecipeDiscoverySource.COOKING_LEVEL]: 3,
	[RecipeDiscoverySource.WITCH]: 4,
	[RecipeDiscoverySource.FARMER]: 5,
	[RecipeDiscoverySource.GASPARD_JO]: 6,
	[RecipeDiscoverySource.ISLAND_BOSS]: 7
};

function isCookingRecipesQuestSource(source: RecipeDiscoverySource): source is CookingRecipesQuestSource {
	return source !== RecipeDiscoverySource.DEFAULT;
}

/**
 * Every source of recipes, in the order the cooking recipes quest displays them
 */
export const COOKING_RECIPES_QUEST_SOURCES: readonly CookingRecipesQuestSource[] = Object.values(RecipeDiscoverySource)
	.filter(isCookingRecipesQuestSource)
	.sort((a, b) => COOKING_RECIPES_QUEST_SOURCE_PLACES[a] - COOKING_RECIPES_QUEST_SOURCE_PLACES[b]);

export abstract class QuestConstants {
	/**
	 * Ordered steps of each step quest, in the order they are displayed.
	 * The progress of a quest is the number of its first steps completed: completing a step implies the previous ones are completed.
	 */
	static readonly STEPS = {
		[QUEST_IDS.EXPEDITION_TALISMANS]: [
			"meetVelanna",
			"anchorTalisman",
			"successfulExpedition",
			"cloneTalisman"
		],
		[QUEST_IDS.SEEDS]: [
			"commonHerb",
			"goldenClover",
			"lunarMoss",
			"ironRoot",
			"nightMushroom",
			"venomousLeaf",
			"fireBulb",
			"meatPlant",
			"crystalFlower",
			"ancientTree"
		],
		[QUEST_IDS.SEALED_LETTER]: [
			"meetRowan",
			"threeLessons",
			"winPvp",
			"joinGuild",
			"fightIslandMonster",
			"meetGuide"
		],
		[QUEST_IDS.SKY_NOTEBOOK]: [
			"meetAstronomer",
			"observeAsteroid",
			"observeHazardous",
			"observeFullMoon",
			"collectFireball",
			"observeAurora",
			"observeGrazer",
			"observeEclipse"
		],
		[QUEST_IDS.VEIL_TALISMAN]: [
			"meetBrann",
			"arenaFights",
			"weakenedFights",
			"veilWeave",
			"islandBosses",
			"crystals",
			"royalSetting",
			"duel"
		]
	} as const satisfies Record<StepQuestId, readonly string[]>;

	/**
	 * Categories of each collection quest, in the order they are displayed
	 */
	static readonly CATEGORIES = {
		[QUEST_IDS.COOKING_RECIPES]: COOKING_RECIPES_QUEST_SOURCES
	} as const satisfies Record<CollectionQuestId, readonly string[]>;

	/**
	 * The sealed letter quest follows Sir Rowan, met in the event that opens the quest for a newcomer or on the roads as a small event,
	 * up to the event where his secret student is revealed
	 */
	static readonly SEALED_LETTER = {
		ROWAN_SMALL_EVENT: "infoFight",
		ROWAN_EVENT_ID: 95,
		GUIDE_EVENT_ID: 96,
		LESSONS: 3
	} as const;

	/**
	 * The sky notebook follows the observations of the sky, from the most common to the rarest. An observation made ahead of
	 * its step is kept and counts once the previous ones are done. Completing each step gives a small reward, the last one a badge
	 */
	static readonly SKY_NOTEBOOK = {
		STEP_REWARDS: {
			meetAstronomer: {
				money: 50, experience: 50
			},
			observeAsteroid: {
				money: 100, experience: 100
			},
			observeHazardous: {
				money: 150, experience: 120
			},
			observeFullMoon: {
				money: 150, experience: 120
			},
			collectFireball: {
				money: 200, experience: 150
			},
			observeAurora: {
				money: 250, experience: 200
			},
			observeGrazer: {
				money: 300, experience: 250
			},
			observeEclipse: {
				money: 600, experience: 500
			}
		}
	} as const;

	/**
	 * Plant to plant in the garden to complete each step of the seeds quest
	 */
	static readonly SEEDS_STEP_PLANTS: Readonly<Record<QuestStepId<typeof QUEST_IDS.SEEDS>, PlantId>> = {
		commonHerb: PlantId.COMMON_HERB,
		goldenClover: PlantId.GOLDEN_CLOVER,
		lunarMoss: PlantId.LUNAR_MOSS,
		ironRoot: PlantId.IRON_ROOT,
		nightMushroom: PlantId.NIGHT_MUSHROOM,
		venomousLeaf: PlantId.VENOMOUS_LEAF,
		fireBulb: PlantId.FIRE_BULB,
		meatPlant: PlantId.MEAT_PLANT,
		crystalFlower: PlantId.CRYSTAL_FLOWER,
		ancientTree: PlantId.ANCIENT_TREE
	};
}

export type QuestStepId<Q extends StepQuestId> = typeof QuestConstants.STEPS[Q][number];

export type QuestCategoryId<Q extends CollectionQuestId> = typeof QuestConstants.CATEGORIES[Q][number];

/**
 * Category of any collection quest
 */
export type CollectionQuestCategoryId = QuestCategoryId<CollectionQuestId>;
