import {
	describe, expect, it
} from "vitest";
import {
	getCallCost, HAIKU, ModelSettings, OPUS, SONNET
} from "../../../../src/core/testCommands/ai/ClaudeModels";

const MILLION_OF_EACH = {
	inputTokens: 1_000_000, cacheWriteTokens: 1_000_000, cacheReadTokens: 1_000_000, outputTokens: 1_000_000
};

describe("getCallCost", () => {
	// Prices of https://platform.claude.com/docs/en/about-claude/pricing, in millionths of a dollar
	it.each<[string, ModelSettings, number]>([
		["Haiku, five times its price as the prompt is long", HAIKU, 5 * (100_000 + 125_000 + 10_000 + 500_000)],
		["Sonnet", SONNET, 2_000_000 + 2_500_000 + 100_000 + 10_000_000],
		["Opus", OPUS, 4_000_000 + 5_000_000 + 200_000 + 20_000_000]
	])("adds the price of each kind of token for %s", (_name, settings, cost) => {
		expect(getCallCost(settings, MILLION_OF_EACH)).toBe(cost);
	});

	it("keeps the normal price of Haiku up to 100,000 tokens, and rounds up", () => {
		expect(getCallCost(HAIKU, {
			inputTokens: 1, cacheWriteTokens: 0, cacheReadTokens: 99_999, outputTokens: 1000
		})).toBe(1501);
	});
});
