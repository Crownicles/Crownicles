import { AffectionEffects } from "../types/AlterationTypes";

/**
 * Where the player finds a remedy of their affection, from where they are
 */
export const REMEDY_SOURCES = {
	// A cooked remedy already in the inventory
	INVENTORY: "inventory",

	// A cooked remedy whose recipe the player knows
	RECIPE_KNOWN: "recipeKnown",

	// A cooked remedy whose recipe the player knows, without a home with a furnace to cook it
	RECIPE_KNOWN_WITHOUT_FURNACE: "recipeKnownWithoutFurnace",

	// A cooked remedy whose recipe the player does not know yet
	RECIPE_UNKNOWN: "recipeUnknown",
	RECIPE_MERCHANTS: "recipeMerchants",
	RECIPE_PROGRESSION: "recipeProgression",

	// A cooked remedy whose recipe the player learns on reaching a cooking level
	RECIPE_AT_COOKING_LEVEL: "recipeAtCookingLevel",

	// A bed or a meal at the inn of the city the player is in
	CITY_INN: "cityInn",

	HOME_BED: "homeBed",
	HOME_OR_INN: "homeOrInn",
	FROZEN_INN: "frozenInn",

	// Away from town, only a bed can also be found at home
	ANY_INN: "anyInn",
	ANY_INN_MEAL: "anyInnMeal",

	// The natural end of the sleeping activity
	SLEEP: "sleep",

	// The arrival in a city at the end of a trip
	CITY_ARRIVAL: "cityArrival",

	// The alteration heal of the guild daily bonus, by chance
	GUILD_BONUS: "guildBonus"
} as const;

export type RemedySource = typeof REMEDY_SOURCES[keyof typeof REMEDY_SOURCES];

/**
 * Effects of an affection shown on its sheet, in this order. The fight effects are told by the fights themselves
 */
export const SHOWN_AFFECTION_EFFECTS = [
	"fragile",
	"healingMultiplier",
	"maxHealthRatio",
	"spreadHealthLossRatio",
	"randomDestination",
	"masksChoices",
	"randomBigEventChoiceChance",
	"fearful",
	"disoriented",
	"hungry",
	"preventsHunger",
	"naturalEndHealthRatio",
	"sluggish",
	"eventSpeedMultiplier",
	"catchesCold",
	"impairedJudgement"
] as const satisfies readonly (keyof AffectionEffects)[];

export type ShownAffectionEffect = typeof SHOWN_AFFECTION_EFFECTS[number];
