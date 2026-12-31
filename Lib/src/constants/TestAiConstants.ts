export abstract class TestAiConstants {
	/**
	 * Longest description of a wanted state a player can send
	 */
	static readonly MAX_REQUEST_LENGTH = 500;

	/**
	 * Limits of a suggestion, so that its confirmation always fits in a Discord embed
	 */
	static readonly MAX_COMMANDS = 100;

	static readonly MAX_COMMAND_LENGTH = 120;

	static readonly MAX_COMMANDS_TOTAL_LENGTH = 3000;

	static readonly MAX_EXPLANATION_LENGTH = 950;

	/**
	 * Fixes suggested in a row when commands keep failing: each one is paid
	 */
	static readonly MAX_FIXES = 3;

	/**
	 * Where a suggestion comes from: the request of the player, the failure of its commands, or Opus, asked by the
	 * player who found the previous suggestion bad
	 */
	static readonly ORIGINS = {
		REQUEST: "request",
		FIX: "fix",
		OPUS: "opus"
	} as const;

	static readonly ERRORS = {
		NOT_CONFIGURED: "notConfigured",
		ALREADY_RUNNING: "alreadyRunning",
		API_FAILURE: "apiFailure",
		NO_COMMAND: "noCommand",
		INVALID_COMMANDS: "invalidCommands",
		NO_FIX: "noFix",
		UNREADABLE_ISSUE: "unreadableIssue",
		BUDGET_SPENT: "budgetSpent"
	} as const;
}

export type TestAiOrigin = (typeof TestAiConstants.ORIGINS)[keyof typeof TestAiConstants.ORIGINS];

export type TestAiError = (typeof TestAiConstants.ERRORS)[keyof typeof TestAiConstants.ERRORS];
