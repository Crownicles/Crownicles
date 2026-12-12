/**
 * Slot of the player an alteration occupies. A player has one activity and one affection at a time
 */
export const ALTERATION_SLOTS = {
	// The character is busy elsewhere: the travel is paused
	ACTIVITY: "activity",

	// The character keeps playing with a handicap of its own: the travel goes on
	AFFECTION: "affection",

	// Not started, dead or nothing: states stored with the activity that are neither an activity nor an affection
	STATE: "state"
} as const;

export type AlterationSlot = typeof ALTERATION_SLOTS[keyof typeof ALTERATION_SLOTS];

/**
 * What cures an affection, outside the cooked remedies
 */
export const ALTERATION_REMEDIES = {
	// The inn room, the bed of the home or of the apartment, a bed offered by a big event outcome
	BED: "bed",

	// The inn meal, the feast of a big event outcome
	MEAL: "meal",

	// The natural end of the sleeping activity
	SLEEP: "sleep",

	// Arriving at a city at the end of a trip
	CITY_ARRIVAL: "cityArrival",

	// The alteration heal of the guild daily bonus
	GUILD_BONUS: "guildBonus"
} as const;

/**
 * Remedies cooked at the furnace of the home, one potion each (see the cooking rework of the alterations)
 */
export const COOKED_REMEDIES = {
	HERBAL_TEA: "herbalTea",
	MOON_INFUSION: "moonInfusion",
	FIERY_BROTH: "fieryBroth",
	STEW: "stew",
	POULTICE: "poultice",
	CRYSTAL_OINTMENT: "crystalOintment"
} as const;

export type CookedRemedy = typeof COOKED_REMEDIES[keyof typeof COOKED_REMEDIES];

/**
 * Where a player can find a cooked remedy, from the most to the least at hand
 */
export const COOKED_REMEDY_AVAILABILITIES = {
	// A potion of the remedy is in the inventory
	IN_INVENTORY: "inInventory",

	// The player knows a recipe of the remedy, to cook at the furnace of the home
	RECIPE_KNOWN: "recipeKnown",

	// The player does not know any recipe of the remedy yet
	RECIPE_UNKNOWN: "recipeUnknown"
} as const;

export type CookedRemedyAvailability = typeof COOKED_REMEDY_AVAILABILITIES[keyof typeof COOKED_REMEDY_AVAILABILITIES];

export type AlterationRemedy = typeof ALTERATION_REMEDIES[keyof typeof ALTERATION_REMEDIES] | CookedRemedy;

/**
 * Ways to leave an activity before its natural end
 */
export const ACTIVITY_EXITS = {
	TOKENS: "tokens",
	TIME_POTION: "timePotion",
	UNLOCK: "unlock",
	GUILD_BONUS: "guildBonus"
} as const;

export type ActivityExit = typeof ACTIVITY_EXITS[keyof typeof ACTIVITY_EXITS];

/**
 * Why an alteration left its slot
 */
export const ALTERATION_END_CAUSES = {
	...ALTERATION_REMEDIES,

	// Its time ran out (and, for an affection, its minimum duration rule is met)
	NATURAL: "natural",

	// A cooked remedy was drunk
	COOKED_REMEDY: "cookedRemedy",

	// Tokens were spent to skip the activity
	TOKENS: "tokens",

	// Another player freed the jailed player
	UNLOCK: "unlock",

	// Another alteration took the slot
	REPLACED: "replaced",

	// A test command
	TEST: "test"
} as const;

export type AlterationEndCause = typeof ALTERATION_END_CAUSES[keyof typeof ALTERATION_END_CAUSES];

/**
 * Until when an affection lasts at least, besides its duration
 */
export const AFFECTION_MINIMUM_DURATION_TRIGGERS = {
	// The end of the next event, mini or big: every player lives the affection at least once
	EVENT_END: "eventEnd",

	// The next choice of a destination, the only moment a random destination plays
	DESTINATION_CHOICE: "destinationChoice"
} as const;

export type AffectionMinimumDurationTrigger = typeof AFFECTION_MINIMUM_DURATION_TRIGGERS[keyof typeof AFFECTION_MINIMUM_DURATION_TRIGGERS];

export abstract class AlterationConstants {
	/**
	 * Health losses of a fragile player (hurt, injured) are multiplied by this value
	 */
	static readonly FRAGILE_HEALTH_LOSS_MULTIPLIER = 1.5;

	/**
	 * Damages a fragile fighter (hurt, injured) receives in its fights are multiplied by this value
	 */
	static readonly FRAGILE_FIGHT_DAMAGE_TAKEN_MULTIPLIER = 1.25;

	/**
	 * Attack and defense of a drunk fighter during the whole fight
	 */
	static readonly DRUNK_FIGHT_MULTIPLIERS = {
		ATTACK: 1.05,
		DEFENSE: 0.7
	} as const;

	/**
	 * Heals of a sick player are multiplied by this value
	 */
	static readonly SICK_HEALING_MULTIPLIER = 0.5;

	/**
	 * Heals of an injured player never bring the health above this ratio of the max health
	 */
	static readonly INJURED_MAX_HEALTH_RATIO = 0.5;

	/**
	 * Ratio of the max health lost over the whole duration of an affection, spread over it
	 */
	static readonly SPREAD_HEALTH_LOSS_RATIOS = {
		STARVING: 0.05,
		BURNING: 0.1,
		FREEZING: 0.05
	} as const;

	/**
	 * A spread health loss never brings the player below this health
	 */
	static readonly SPREAD_HEALTH_LOSS_MIN_HEALTH = 1;

	/**
	 * Ratio of the max health recovered per hour slept, credited at the end of the sleep
	 */
	static readonly SLEEP_HEALTH_RATIO_PER_HOUR = 0.05;

	/**
	 * Chance that a drunk player sees the possibility of a big event drawn at random
	 */
	static readonly DRUNK_RANDOM_CHOICE_CHANCE = 1 / 3;

	/**
	 * Chance that the ultimate soup of their pet eaten by a hungry character cures the hunger
	 */
	static readonly HUNGRY_ULTIMATE_FOOD_CURE_CHANCE = 1 / 5;

	/**
	 * When a second affection arrives, the longest one stays, extended by this ratio of the other one
	 */
	static readonly SECOND_AFFECTION_EXTENSION_RATIO = 0.5;

	/**
	 * Remedies that cure every affection
	 */
	static readonly REMEDIES_CURING_EVERY_AFFECTION: readonly AlterationRemedy[] = [ALTERATION_REMEDIES.GUILD_BONUS];
}
