/**
 * What a command or an action of the report does, so that an alteration refuses it or not. Every command declares one
 * (`action` of its requirements); an action no family nor flag lists below is never refused by an alteration
 */
export const BLOCKABLE_ACTIONS = {
	// Consult: /profile, /top, /inventory, /map, /missions, /pet, /guild, /guildshelter, /guildstorage, /fighthistory, /classesinfo, /rarity, /blessing, /help, /update, /ping
	CONSULT: "consult",

	// Settle: /defense, /petnick
	SETTINGS: "settings",

	// /leaguereward, claimed on sunday only
	LEAGUE_REWARD: "leagueReward",

	// Take back a pet coming back from an expedition
	PET_EXPEDITION_RETURN: "petExpeditionReturn",

	// The report and its tokens: the report shows the screen of the activity and its exits itself
	REPORT: "report",

	// The way back from death, refused by death only through the state of the player
	RESPAWN: "respawn",

	// Manage one's guild: /guildinvite, /guildkick, /guildelder, /guildelderremove, /guilddescription, /guildleave, /guilddailybonus
	GUILD_MANAGEMENT: "guildManagement",

	// The menu of the city
	CITY: "city",

	// A purchase at the notary: home, home upgrade, move, apartment, guild domain. Paying a debt or claiming a rent are not
	NOTARY_PURCHASE: "notaryPurchase",

	// /drink
	DRINK: "drink",

	// Simple gestures: /equip, /sell, /dailybonus
	SIMPLE_GESTURES: "simpleGestures",

	// /petfeed
	PET_FEED: "petFeed",

	// /pettransfer
	PET_TRANSFER: "petTransfer",

	// Caress one's pet, send it on an expedition, /petfree
	PET_HANDLING: "petHandling",

	// Act in one's garden (plant, water, harvest, compost); /garden itself only consults
	GARDEN: "garden",

	// /guildcreate
	GUILD_CREATION: "guildCreation",

	// /petsell, to sell as well as to buy
	PET_SALE: "petSale",

	// /classes
	CLASS_CHANGE: "classChange",

	// /unlock
	UNLOCK: "unlock",

	// /fight, king guards included
	RANKED_FIGHT: "rankedFight",

	// /friendlyfight
	FRIENDLY_FIGHT: "friendlyFight",

	// /joinboat
	JOIN_BOAT: "joinBoat"
} as const;

export type BlockableAction = typeof BLOCKABLE_ACTIONS[keyof typeof BLOCKABLE_ACTIONS];

/**
 * Families of the activities, by what the character can still do during them
 */
export const ACTIVITY_FAMILIES = {
	// Out of action and unable to manage anything: sleeping
	ASLEEP: "asleep",

	// Out of action, but still managing one's guild: jailed
	LOCKED_UP: "lockedUp",

	// Busy elsewhere, still making simple gestures: occupied, working, fished, sore feet
	BUSY: "busy"
} as const;

export type ActivityFamily = typeof ACTIVITY_FAMILIES[keyof typeof ACTIVITY_FAMILIES];

/**
 * What a busy character cannot do: fight, travel, train, take steps. The city stays closed
 */
const BUSY_BLOCKS: readonly BlockableAction[] = [
	BLOCKABLE_ACTIONS.CITY,
	BLOCKABLE_ACTIONS.NOTARY_PURCHASE,
	BLOCKABLE_ACTIONS.PET_SALE,
	BLOCKABLE_ACTIONS.CLASS_CHANGE,
	BLOCKABLE_ACTIONS.UNLOCK,
	BLOCKABLE_ACTIONS.RANKED_FIGHT,
	BLOCKABLE_ACTIONS.FRIENDLY_FIGHT,
	BLOCKABLE_ACTIONS.JOIN_BOAT
];

/**
 * What a character out of action cannot do either: anything that needs to act in the world
 */
const OUT_OF_ACTION_BLOCKS: readonly BlockableAction[] = [
	...BUSY_BLOCKS,
	BLOCKABLE_ACTIONS.DRINK,
	BLOCKABLE_ACTIONS.SIMPLE_GESTURES,
	BLOCKABLE_ACTIONS.PET_FEED,
	BLOCKABLE_ACTIONS.PET_TRANSFER,
	BLOCKABLE_ACTIONS.PET_HANDLING,
	BLOCKABLE_ACTIONS.GARDEN,
	BLOCKABLE_ACTIONS.GUILD_CREATION
];

/**
 * The actions each family of activities refuses (the inventory of #5194)
 */
export const ACTIVITY_FAMILY_BLOCKS: Readonly<Record<ActivityFamily, readonly BlockableAction[]>> = {
	[ACTIVITY_FAMILIES.ASLEEP]: [...OUT_OF_ACTION_BLOCKS, BLOCKABLE_ACTIONS.GUILD_MANAGEMENT],
	[ACTIVITY_FAMILIES.LOCKED_UP]: OUT_OF_ACTION_BLOCKS,
	[ACTIVITY_FAMILIES.BUSY]: BUSY_BLOCKS
};

/**
 * Flags of the effects of an affection that refuse actions, in the order their refusal is told when several refuse the
 * same action. The blocks follow these shared flags, not the affections: a fusion declaring the flag refuses the same
 */
export const AFFECTION_BLOCKING_FLAGS = {
	FEARFUL: "fearful",
	DISORIENTED: "disoriented",
	IMPAIRED_JUDGEMENT: "impairedJudgement"
} as const;

export type AffectionBlockingFlag = typeof AFFECTION_BLOCKING_FLAGS[keyof typeof AFFECTION_BLOCKING_FLAGS];

/**
 * The actions each flag of an affection refuses: only what the personality of the affection explains
 */
export const AFFECTION_FLAG_BLOCKS: Readonly<Record<AffectionBlockingFlag, readonly BlockableAction[]>> = {
	// The fear: no ranked fight, no boat to the island
	[AFFECTION_BLOCKING_FLAGS.FEARFUL]: [BLOCKABLE_ACTIONS.RANKED_FIGHT, BLOCKABLE_ACTIONS.JOIN_BOAT],

	// The port cannot be found anymore
	[AFFECTION_BLOCKING_FLAGS.DISORIENTED]: [BLOCKABLE_ACTIONS.JOIN_BOAT],

	// Nothing gets signed: class, pet sale, guild creation, purchase at the notary
	[AFFECTION_BLOCKING_FLAGS.IMPAIRED_JUDGEMENT]: [
		BLOCKABLE_ACTIONS.CLASS_CHANGE,
		BLOCKABLE_ACTIONS.PET_SALE,
		BLOCKABLE_ACTIONS.GUILD_CREATION,
		BLOCKABLE_ACTIONS.NOTARY_PURCHASE
	]
};
