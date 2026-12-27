/** What the player wants to do with whoever they are looking for. */
export const PLAYER_SEARCH_PURPOSES = {
	GUILD_INVITE: "guildInvite",
	UNLOCK: "unlock",
	PET_SALE: "petSale",
	PROFILE: "profile"
} as const;
export type PlayerSearchPurpose = typeof PLAYER_SEARCH_PURPOSES[keyof typeof PLAYER_SEARCH_PURPOSES];

/** Why a player found cannot be chosen. */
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

/** A player found by their name, known to the app by an opaque handle only. */
export type FoundPlayer = {
	playerRef: string;
	name: string;
	level: number;
	classId: number;
	obstacle?: PlayerSearchObstacle;

	/** The player who searches: only found among the profiles to read. */
	self?: boolean;
};

export type PlayerSearchOutcome =
	| {
		type: "found"; players: FoundPlayer[];
	}

	/** Too many searches in a row, or names that cannot be read for now. */
	| { type: "tooMany" | "unavailable" };
