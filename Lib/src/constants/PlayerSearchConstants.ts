/** What the player wants to do with whoever they are looking for: each has its own reasons to refuse someone */
export const PLAYER_SEARCH_PURPOSES = {
	GUILD_INVITE: "guildInvite",
	UNLOCK: "unlock",
	PET_SALE: "petSale",
	PROFILE: "profile"
} as const;

export type PlayerSearchPurpose = typeof PLAYER_SEARCH_PURPOSES[keyof typeof PLAYER_SEARCH_PURPOSES];

/** Why a player found cannot be chosen */
export const PLAYER_SEARCH_OBSTACLES = {
	LEVEL_TOO_LOW: "levelTooLow",
	ALREADY_IN_GUILD: "alreadyInGuild",
	SAME_GUILD: "sameGuild",
	DEAD: "dead",
	ON_ISLAND: "onIsland",
	NOT_JAILED: "notJailed",
	HAS_PET: "hasPet"
} as const;

export type PlayerSearchObstacle = typeof PLAYER_SEARCH_OBSTACLES[keyof typeof PLAYER_SEARCH_OBSTACLES];

export abstract class PlayerSearchConstants {
	/** Letters needed before looking for anyone */
	static readonly MIN_LENGTH = 2;

	/** Discord allows display names of 32 characters */
	static readonly MAX_LENGTH = 32;

	/** Players shown for a search */
	static readonly MAX_RESULTS = 8;
}
