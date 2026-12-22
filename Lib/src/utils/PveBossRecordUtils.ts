import {
	PveBossPersonalRecord, PveBossRecordAction
} from "../types/PveBossRecord";

const SWIFT_VICTORY_MAX_TURNS = 10;
const LONG_VICTORY_MIN_TURNS = 20;

/** How the archivist tells a victory, by its length: each value is a context of its `personal.story` text. */
export const PVE_BOSS_RECORD_STORIES = {
	SWIFT: "swift",
	STANDARD: "standard",
	LONG: "long"
} as const;
export type PveBossRecordStory = typeof PVE_BOSS_RECORD_STORIES[keyof typeof PVE_BOSS_RECORD_STORIES];

export function pveBossRecordStory(turns: number): PveBossRecordStory {
	if (turns <= SWIFT_VICTORY_MAX_TURNS) {
		return PVE_BOSS_RECORD_STORIES.SWIFT;
	}
	return turns >= LONG_VICTORY_MIN_TURNS ? PVE_BOSS_RECORD_STORIES.LONG : PVE_BOSS_RECORD_STORIES.STANDARD;
}

/** The action used most in the fight, the first one on a tie; undefined when none was logged. */
export function dominantBossRecordAction(record: Pick<PveBossPersonalRecord, "actions">): PveBossRecordAction | undefined {
	let dominant: PveBossRecordAction | undefined;
	for (const action of record.actions) {
		if (!dominant || action.count > dominant.count) {
			dominant = action;
		}
	}
	return dominant;
}
