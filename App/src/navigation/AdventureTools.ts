import type { Href } from "expo-router";

/** The search parameter through which another screen asks the adventure to open one of its tools. */
export const ADVENTURE_TOOL_PARAM = "tool";

export const ADVENTURE_TOOL_NAMES = {
	MAP: "map", MISSIONS: "missions", JOURNAL: "journal"
} as const;
export type AdventureToolName = typeof ADVENTURE_TOOL_NAMES[keyof typeof ADVENTURE_TOOL_NAMES];

/** Asks for the adventure itself: a tool left open covers it, and going to the page one is already on closes nothing. */
export const NO_ADVENTURE_TOOL = "none";
export const ADVENTURE_HOME: Href = {
	pathname: "/", params: { [ADVENTURE_TOOL_PARAM]: NO_ADVENTURE_TOOL }
};

/** The missions live on the adventure: every screen reaches them there. */
export const ADVENTURE_MISSIONS: Href = {
	pathname: "/", params: { [ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.MISSIONS }
};

/** The map and the memories also open over a city, where the journey page that holds them is not drawn. */
export const ADVENTURE_MAP: Href = {
	pathname: "/", params: { [ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.MAP }
};
export const ADVENTURE_JOURNAL: Href = {
	pathname: "/", params: { [ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.JOURNAL }
};

/** The search parameter through which another screen asks the missions to open on one of their views. */
export const MISSIONS_VIEW_PARAM = "missionsView";

export const MISSIONS_VIEWS = {
	MISSIONS: "missions", QUESTS: "quests", KING_CHALLENGE: "kingChallenge"
} as const;
export type MissionsView = typeof MISSIONS_VIEWS[keyof typeof MISSIONS_VIEWS];

/** The quests are a view of the missions, as on Discord. */
export const ADVENTURE_QUESTS: Href = {
	pathname: "/",
	params: {
		[ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.MISSIONS, [MISSIONS_VIEW_PARAM]: MISSIONS_VIEWS.QUESTS
	}
};

/** The king's challenge is a view of the missions, as on Discord. */
export const ADVENTURE_KING_CHALLENGE: Href = {
	pathname: "/",
	params: {
		[ADVENTURE_TOOL_PARAM]: ADVENTURE_TOOL_NAMES.MISSIONS, [MISSIONS_VIEW_PARAM]: MISSIONS_VIEWS.KING_CHALLENGE
	}
};
