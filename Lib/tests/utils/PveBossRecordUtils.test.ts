import { describe, expect, it } from "vitest";
import {
	dominantBossRecordAction, pveBossRecordStory
} from "../../src/utils/PveBossRecordUtils";

describe("pveBossRecordStory", () => {
	it.each([
		[1, "swift"],
		[10, "swift"],
		[11, "standard"],
		[19, "standard"],
		[20, "long"],
		[45, "long"]
	])("tells a victory in %i turns as %s", (turns, story) => {
		expect(pveBossRecordStory(turns)).toBe(story);
	});
});

describe("dominantBossRecordAction", () => {
	it("keeps the most used action, the first one on a tie", () => {
		const first = {
			actionId: "simpleAttack", count: 4
		};
		expect(dominantBossRecordAction({ actions: [{ actionId: "quickAttack", count: 1 }, first, { actionId: "heavyAttack", count: 4 }] })).toEqual(first);
	});

	it("has none when no action was logged", () => {
		expect(dominantBossRecordAction({ actions: [] })).toBeUndefined();
	});
});
