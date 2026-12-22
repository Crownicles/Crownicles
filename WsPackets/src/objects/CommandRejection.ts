import {
	ActivityExit, AffectionRefusal, AffectionSheet
} from "./Affection";

export const COMMAND_REJECTIONS = {
	LEVEL: "level",
	EFFECT: "effect",
	ORACLE: "oracle",
	GUILD: "guild",
	GUILD_ROLE: "guildRole",
	LOCATION: "location",
	DEBT: "debt"
} as const;

export type CommandRejection =
	| {
		type: typeof COMMAND_REJECTIONS.LEVEL; requiredLevel: number;
	}
	| {
		type: typeof COMMAND_REJECTIONS.EFFECT;
		currentEffectId: string;
		remainingTime: number;

		/** Set when an affection, not an activity, refuses the action: why, and how to cure it. */
		affectionRefusal?: AffectionRefusal;
		affectionSheet?: AffectionSheet;

		/** The ways out of the activity the player can take right now. */
		exits?: ActivityExit[];
	}
	| { type: typeof COMMAND_REJECTIONS.ORACLE }
	| { type: typeof COMMAND_REJECTIONS.GUILD }
	| {
		type: typeof COMMAND_REJECTIONS.GUILD_ROLE; role: number;
	}
	| { type: typeof COMMAND_REJECTIONS.LOCATION }

	// The money of the player is frozen until the debt is repaid at a notary
	| {
		type: typeof COMMAND_REJECTIONS.DEBT; debt: number;
	};
