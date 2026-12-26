/**
 * The pieces of game state screens read.
 *
 * Actions declare which of these they invalidate, so no screen has to know what a given action
 * changed elsewhere in the game.
 */
export const GAME_ENTITIES = {
	PROFILE: "profile",
	REPORT: "report",
	MAP: "map",
	VERSION: "version",
	PING: "ping",
	PET: "pet",
	SHELTER: "shelter",
	INVENTORY: "inventory",
	HOME_CHEST: "homeChest",
	COOKING: "cooking",
	GARDEN: "garden",
	GUILD: "guild",
	GUILD_STORAGE: "guildStorage",
	GUILD_DOMAIN: "guildDomain",
	MISSIONS: "missions",
	CLASSES: "classes",
	FIGHT_HISTORY: "fightHistory",
	ADVENTURE_HISTORY: "adventureHistory",
	LEAGUES: "leagues",
	RANKINGS: "rankings",
	BOSS_RECORDS: "bossRecords",
	BOSS_LEADERBOARD: "bossLeaderboard",
	RARITY: "rarity",
	BLESSING: "blessing",
	NOTIFICATION_PREFERENCES: "notificationPreferences",
	APP_STATE: "appState",
	TEST_COMMANDS: "testCommands"
} as const;

export type GameEntity = typeof GAME_ENTITIES[keyof typeof GAME_ENTITIES];

export type GameQueryKey = readonly [GameEntity];

/**
 * Builds the cache key of an entity.
 *
 * Reads and invalidations both go through here, so the two can never drift apart.
 * @param entity Piece of game state being addressed
 */
export function gameKey(entity: GameEntity): GameQueryKey {
	return [entity];
}
