/** What a member of a guild needs to free the pets of its shelter */
export type ShelterReleaseTerms = {

	/** Until then, a newcomer can take no pet out of the shelter; omitted once trusted */
	probationEndsAt?: number;

	/** Until then, the player who has just freed a pet can't free another one; omitted when they can */
	cooldownEndsAt?: number;

	/** For each pet, in the order of the shelter: what freeing it costs, and what the player lacks to pay it */
	pets: {
		cost: number;
		missingMoney?: number;
	}[];
};
