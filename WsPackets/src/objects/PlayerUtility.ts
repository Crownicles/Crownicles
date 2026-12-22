/** What coming back to life costs: the money carried pays first, the rest is owed at the notary. */
export type RespawnCharges = {
	lostScore: number;
	repairBill: number;
	paidMoney: number;
	debtAdded: number;

	/** Part of the bill above the debt cap. */
	debtErased: number;

	/** Total debt owed at the notary. */
	debt: number;
};

export type RespawnResult = RespawnCharges & {
	health: number;
	maxHealth: number;

	/** Part of the health the rest while down gave back. */
	restedHealth: number;

	/** The alteration of the lethal blow, given back with its duration in minutes. */
	alteration?: {
		effectId: string;
		duration: number;
	};
};

export const PLAYER_EFFECTS = {
	DEAD: "dead",
	NOT_STARTED: "notStarted",
	OCCUPIED: "occupied"
} as const;

export const PLAYER_UTILITY_ERRORS = {
	ALREADY_ALIVE: "alreadyAlive",
	NO_PLAYER: "noPlayer",
	NOT_JAILED: "notJailed",
	SELF: "self",
	CANCELLED: "cancelled",
	NO_GUILD: "noGuild",
	TOO_MANY_RUNS: "tooManyRuns",
	NO_MEMBER_ON_BOAT: "noMemberOnBoat",
	NOT_TRAVELLING: "notTravelling",
	NO_ENERGY: "noEnergy",
	NO_GEMS: "noGems"
} as const;
export type PlayerUtilityError = typeof PLAYER_UTILITY_ERRORS[keyof typeof PLAYER_UTILITY_ERRORS];
export type PlayerUtilityOutcome =
	| {
		type: "respawn"; respawn: RespawnResult;
	}
	| {
		type: "respawnWait";
		fullRecoveryAt: number;

		/** The terms changed since they were shown: nothing happened. */
		quoteChanged?: boolean;
	}
	| {
		type: "unlocked"; playerName?: string;
	}
	| {
		type: "boat"; score: number;
	}
	| {
		type: "money"; money: number;
	}
	| {
		type: "error"; error: PlayerUtilityError;
	};
