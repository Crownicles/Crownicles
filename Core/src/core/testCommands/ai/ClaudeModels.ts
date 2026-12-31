import {
	asSeconds, Millisecond
} from "../../../../../Lib/src/types/TimeTypes";
import { secondsToMilliseconds } from "../../../../../Lib/src/utils/TimeUtils";

/**
 * Dollars per million tokens, from https://platform.claude.com/docs/en/about-claude/pricing. The cache is the one of 5 minutes
 */
type ModelPrices = {
	input: number;
	cacheWrite: number;
	cacheRead: number;
	output: number;
};

export type ModelSettings = {
	model: string;
	effort: "medium" | "high";
	timeout: Millisecond;

	/** Budget of an answer, the thinking of the model included */
	maxTokens: number;
	prices: ModelPrices;

	/** Every price is multiplied for the prompts longer than this number of tokens */
	longPrompt?: {
		threshold: number;
		multiplier: number;
	};
};

/**
 * Tokens of a call, as the API counts them
 */
export type CallTokens = {
	inputTokens: number;
	cacheWriteTokens: number;
	cacheReadTokens: number;
	outputTokens: number;
};

export const HAIKU: ModelSettings = {
	model: "claude-haiku-5-5",
	effort: "medium",
	timeout: secondsToMilliseconds(asSeconds(60)),
	maxTokens: 8000,
	prices: {
		input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5
	},
	longPrompt: {
		threshold: 100_000, multiplier: 5
	}
};

/**
 * For the issues: Haiku misses too many steps of a reproduction
 */
export const SONNET: ModelSettings = {
	model: "claude-sonnet-5-6",
	effort: "high",
	timeout: secondsToMilliseconds(asSeconds(120)),
	maxTokens: 20_000,
	prices: {
		input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10
	}
};

/**
 * The most expensive one: only used when the player asks for it
 */
export const OPUS: ModelSettings = {
	model: "claude-opus-5-6",
	effort: "high",
	timeout: secondsToMilliseconds(asSeconds(180)),
	maxTokens: 20_000,
	prices: {
		input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20
	}
};

/**
 * Cost of a call in millionths of a dollar, rounded up
 */
export function getCallCost({
	prices, longPrompt
}: ModelSettings, {
	inputTokens, cacheWriteTokens, cacheReadTokens, outputTokens
}: CallTokens): number {
	const promptTokens = inputTokens + cacheWriteTokens + cacheReadTokens;
	const multiplier = longPrompt && promptTokens > longPrompt.threshold ? longPrompt.multiplier : 1;
	return Math.ceil(multiplier * (
		inputTokens * prices.input
		+ cacheWriteTokens * prices.cacheWrite
		+ cacheReadTokens * prices.cacheRead
		+ outputTokens * prices.output
	));
}
