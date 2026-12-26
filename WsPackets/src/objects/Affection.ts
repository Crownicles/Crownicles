/** Mirrors Lib's alteration constants, kept in step by `WireEnums.test.ts`. */
export const ALTERATION_REMEDIES = {
	BED: "bed",
	MEAL: "meal",
	SLEEP: "sleep",
	CITY_ARRIVAL: "cityArrival",
	GUILD_BONUS: "guildBonus",
	HERBAL_TEA: "herbalTea",
	MOON_INFUSION: "moonInfusion",
	HOT_SOUP: "hotSoup",
	HEALING_BALM: "healingBalm"
} as const;
export type AlterationRemedy = typeof ALTERATION_REMEDIES[keyof typeof ALTERATION_REMEDIES];

/** Where the player finds a remedy, from where they are. */
export const REMEDY_SOURCES = {
	INVENTORY: "inventory",
	RECIPE_KNOWN: "recipeKnown",
	RECIPE_KNOWN_WITHOUT_FURNACE: "recipeKnownWithoutFurnace",
	RECIPE_UNKNOWN: "recipeUnknown",
	RECIPE_MERCHANTS: "recipeMerchants",
	RECIPE_PROGRESSION: "recipeProgression",
	RECIPE_AT_COOKING_LEVEL: "recipeAtCookingLevel",
	CITY_INN: "cityInn",
	HOME_BED: "homeBed",
	HOME_OR_INN: "homeOrInn",
	FROZEN_INN: "frozenInn",
	ANY_INN: "anyInn",
	ANY_INN_MEAL: "anyInnMeal",
	SLEEP: "sleep",
	CITY_ARRIVAL: "cityArrival",
	GUILD_BONUS: "guildBonus"
} as const;
export type RemedySource = typeof REMEDY_SOURCES[keyof typeof REMEDY_SOURCES];

export type RemedyAvailability = {
	remedy: AlterationRemedy;
	source: RemedySource;

	/** When the remedy can be taken again, epoch milliseconds. */
	availableAt?: number;

	/** The cooking level teaching the recipe of the remedy. */
	cookingLevel?: number;
	progression?: {
		requiredLevel: number;
		requiredMissions: number;
	};

	/** The player can take it where they stand, once available. */
	atHand?: true;

	/** Only for an affection some remedies cure partly: what is left once this one is taken, nothing if it cures it all. */
	cure?: { remainingAffectionId?: string };
};

/** What keeps an affection going beyond its duration, until it happens. */
export const AFFECTION_TRIGGERS = {
	EVENT_END: "eventEnd",
	DESTINATION_CHOICE: "destinationChoice"
} as const;
export type AffectionTrigger = typeof AFFECTION_TRIGGERS[keyof typeof AFFECTION_TRIGGERS];

/** What an affection does, until when, and how to cure it from where the player is. */
export type AffectionSheet = {
	affectionId: string;

	/** Earliest natural end, epoch milliseconds. */
	endTime: number;

	/** Absent once the trigger has been met: the affection then only lasts its duration. */
	pendingTrigger?: AffectionTrigger;

	/** What it does outside the fights, as keys of `models:alterations.effects`, in the order they are shown. */
	effects: string[];

	/** Affections whose effects this one kept when it replaced them, the most recent first. */
	inheritedFrom?: string[];
	remedies: RemedyAvailability[];

	/** The health potions shorten it, whatever the health of the player. */
	easedByHealthPotions?: true;
};

/** Part of a health change due to the affection of the player. */
export type HealthAffectionShare = {
	affectionId: string;

	/** The change without the affection. */
	nominal: number;

	/** The change once the affection applied. */
	affected: number;
};

/** Part of a health loss due to an affection, already included in the total. */
export type ExtraDamage = {
	affectionId: string;
	amount: number;
};

export type TimedAffection = {
	id: string;
	endTime: number;
	pendingTrigger?: AffectionTrigger;
};

/** The affection an exit prolongs instead of giving its own, and by how many milliseconds. */
export type ProlongedAffection = {
	id: string;
	extension: number;
};

/** An affection that just fell on the player, with what it did to the one before. */
export type AffectionNotice = {
	sheet: AffectionSheet;

	/** Absent for a new affection, equal to the sheet's for a prolongation. */
	previousAffectionId?: string;
	activity?: {
		id: string;
		endTime: number;
	};
};

export const ALTERATION_END_CAUSES = {
	BED: "bed",
	MEAL: "meal",
	SLEEP: "sleep",
	CITY_ARRIVAL: "cityArrival",
	GUILD_BONUS: "guildBonus",
	NATURAL: "natural",
	COOKED_REMEDY: "cookedRemedy",
	DOCTOR: "doctor",
	TOKENS: "tokens",
	UNLOCK: "unlock",
	FORCED_WAKE: "forcedWake",
	SET_OFF: "setOff",
	REPLACED: "replaced",
	TEST: "test"
} as const;
export type AlterationEndCause = typeof ALTERATION_END_CAUSES[keyof typeof ALTERATION_END_CAUSES];

/** How to leave an activity before its natural end. */
export const ACTIVITY_EXITS = {
	TOKENS: "tokens",
	TIME_POTION: "timePotion",
	UNLOCK: "unlock",
	GUILD_BONUS: "guildBonus",
	FORCED_WAKE: "forcedWake",
	SET_OFF: "setOff"
} as const;
export type ActivityExit = typeof ACTIVITY_EXITS[keyof typeof ACTIVITY_EXITS];

/** Which effect of an affection refuses which action: together they pick the sentence told to the player. */
export type AffectionRefusal = {
	flag: string;
	action: string;
};

export type SetOffCost = {
	healthCost: number;

	/** Refused when the health does not exceed the cost: setting off never kills. */
	canSetOff: boolean;
	prolongedAffection?: ProlongedAffection;
};

export type WakeUpOffer = {

	/** How long, in milliseconds, the player is tired at least. */
	tiredDuration: number;
	prolongedAffection?: ProlongedAffection;
};

export const SET_OFF_REFUSALS = {
	NOT_SORE_FEET: "notSoreFeet",
	NOT_ENOUGH_HEALTH: "notEnoughHealth"
} as const;
export type SetOffRefusal = typeof SET_OFF_REFUSALS[keyof typeof SET_OFF_REFUSALS];

export const HEALTH_ALERTS = {
	LOW_HEALTH: "lowHealth",
	ONE_HIT: "oneHit"
} as const;

/** Death threatens the player: why, and the heals in reach when their health is low. */
export type HealthAlert = {
	alert: typeof HEALTH_ALERTS[keyof typeof HEALTH_ALERTS];
	heals?: {
		potion: boolean;
		inn: boolean;
		homeBed: boolean;
	};
};
