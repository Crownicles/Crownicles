import { describe, expect, it } from "vitest";
import { verifyPossibilityCondition } from "../../../src/data/events/PossibilityCondition";
import Player from "../../../src/core/database/game/models/Player";

const player = (level: number): Player => ({ level } as Player);

describe("verifyPossibilityCondition", () => {
	it("shows a possibility asking for a trace only while the intro shows one of its traces", async () => {
		const condition = { introVariants: ["friend", "rival"] };
		expect(await verifyPossibilityCondition(condition, player(1), "friend")).toBe(true);
		expect(await verifyPossibilityCondition(condition, player(1), "rival")).toBe(true);
		expect(await verifyPossibilityCondition(condition, player(1), "acquaintance")).toBe(false);
		expect(await verifyPossibilityCondition(condition, player(1))).toBe(false);
	});

	it("asks for both the level and the trace when the condition has both", async () => {
		const condition = { level: 125, introVariants: ["friend"] };
		expect(await verifyPossibilityCondition(condition, player(125), "friend")).toBe(true);
		expect(await verifyPossibilityCondition(condition, player(124), "friend")).toBe(false);
		expect(await verifyPossibilityCondition(condition, player(130))).toBe(false);
	});
});
