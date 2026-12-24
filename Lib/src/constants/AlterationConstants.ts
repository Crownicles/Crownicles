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
	HOT_SOUP: "hotSoup",
	HEALING_BALM: "healingBalm"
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

	// The player knows a recipe of the remedy, but has no home with a furnace to cook it
	RECIPE_KNOWN_WITHOUT_FURNACE: "recipeKnownWithoutFurnace",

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
	GUILD_BONUS: "guildBonus",

	// Waking up before the end of the sleep, which leaves the character tired
	FORCED_WAKE: "forcedWake",

	// Walking again on sore feet, for health, which leaves the character slow
	SET_OFF: "setOff"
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

	DOCTOR: "doctor",

	// Tokens were spent to skip the activity
	TOKENS: "tokens",

	// Another player freed the jailed player
	UNLOCK: "unlock",

	// The player woke up before the end of the sleep
	FORCED_WAKE: "forcedWake",

	// The player walked again on sore feet
	SET_OFF: "setOff",

	// Another alteration took the slot
	REPLACED: "replaced",

	// A test command
	TEST: "test"
} as const;

export type AlterationEndCause = typeof ALTERATION_END_CAUSES[keyof typeof ALTERATION_END_CAUSES];

/**
 * Why setting off again on sore feet is refused
 */
export const SET_OFF_REFUSALS = {
	// The feet no longer hurt: the activity ended or changed
	NOT_SORE_FEET: "notSoreFeet",

	// The health of the player does not exceed the cost: setting off never kills
	NOT_ENOUGH_HEALTH: "notEnoughHealth"
} as const;

export type SetOffRefusal = typeof SET_OFF_REFUSALS[keyof typeof SET_OFF_REFUSALS];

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
	static readonly HEALTH_POTION_MINUTES_PER_POWER = 1;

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
		FREEZING: 0.05,
		FAMISHED: 0.15,
		HYPOTHERMIA: 0.15,
		INFECTED_WOUND: 0.1,
		WEAKENED: 0.05
	} as const;

	/**
	 * Speed of a famished fighter during the whole fight
	 */
	static readonly FAMISHED_SPEED_MULTIPLIER = 0.5;

	/**
	 * An elemental weapon of the opposite element halves the spread health loss of burning, freezing and hypothermia
	 */
	static readonly ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING = 0.5;

	/**
	 * Heals of a feverish player wielding a frost weapon: the cold brings the fever down
	 */
	static readonly FEVERISH_SOFTENED_HEALING_MULTIPLIER = 0.75;

	/**
	 * A dead drunk character sleeps this long, then wakes up dizzy
	 */
	static readonly DEAD_DRUNK_SLEEP_MINUTES = 180;

	/**
	 * Waking up before the end of the sleep leaves the character tired for this many times the sleep skipped
	 */
	static readonly TIRED_SKIPPED_SLEEP_MULTIPLIER = 2;

	/**
	 * A tired character falling asleep sleeps the rest of their tiredness plus at least this long
	 */
	static readonly TIRED_MINIMUM_EXTRA_SLEEP_MINUTES = 180;

	/**
	 * A tired character taking a bed during its cooldown sleeps this share of the rest of their tiredness: the sleep skipped
	 */
	static readonly TIRED_CATCH_UP_SLEEP_RATIO = 0.5;

	/**
	 * Health lost per hour of travel left when setting off again on sore feet, pro rata
	 */
	static readonly SET_OFF_HEALTH_COST_PER_HOUR = 5;

	/**
	 * Speed of a soaked character in the events, the same as in the fights
	 */
	static readonly SOAKED_EVENT_SPEED_MULTIPLIER = 0.6;

	/**
	 * Chance that a soaked character left to dry in a cold or damp scenery catches something
	 */
	static readonly CATCH_COLD_CHANCE = 0.25;

	/**
	 * Ratio of the max health a well-fed character recovers at the natural end of their digestion: as much as the hunger takes
	 */
	static readonly WELL_FED_HEALTH_RATIO = 0.05;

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
	 * When a second affection arrives, the result lasts as long as the longest of the two, extended by this ratio of the other one
	 */
	static readonly SECOND_AFFECTION_EXTENSION_RATIO = 0.5;

	/**
	 * Remedies that cure every affection
	 */
	static readonly REMEDIES_CURING_EVERY_AFFECTION: readonly AlterationRemedy[] = [ALTERATION_REMEDIES.GUILD_BONUS];
}
