/** The bosses of the last islands, whose records the castle's archivist keeps, in the order Discord lists them. */
export const FINAL_BOSS_IDS = {
	MAGMA_TITAN: "magmaTitan",
	MALE_ICE_DRAGON: "maleIceDragon",
	FEMALE_ICE_DRAGON: "femaleIceDragon",
	KRAKEN: "kraken",
	LEVIATHAN: "leviathan"
} as const;
export type FinalBossId = typeof FINAL_BOSS_IDS[keyof typeof FINAL_BOSS_IDS];

/** How the archivist tells a victory: each value is a context of its `personal.story` text. */
export const BOSS_RECORD_STORIES = {
	SWIFT: "swift",
	STANDARD: "standard",
	LONG: "long"
} as const;
export type BossRecordStory = typeof BOSS_RECORD_STORIES[keyof typeof BOSS_RECORD_STORIES];

/** The player's greatest victory over a boss. */
export type BossPersonalRecord = {
	monsterId: FinalBossId;
	monsterLevel: number;
	classId: number;
	turns: number;

	/** When the boss was beaten, in milliseconds. */
	date: number;
	story: BossRecordStory;

	/** The action used most in that fight; absent when none was logged. */
	favouriteAction?: {
		actionId: string; count: number;
	};
};

/** A line of a boss leaderboard; its rank is its position in the list. */
export type BossLeaderboardEntry = {
	name?: string;

	/** Opens the player's profile, as a ranking entry's `playerRef` does. */
	playerRef: string;

	/** The player reading the leaderboard. */
	sameContext: boolean;
	monsterLevel: number;
	turns: number;
};
