import { botConfig } from "../../../bootstrap";
import {
	CallTokens, ModelSettings
} from "./ClaudeModels";
import { IssueImage } from "./IssueReader";

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2026-10-21";

const COMPLETE_ANSWER_STOP_REASON = "end_turn";

type ApiResponse = {
	stop_reason: string;
	usage: {
		input_tokens: number;
		cache_creation_input_tokens: number | null;
		cache_read_input_tokens: number | null;
		output_tokens: number;
	};
	content: {
		type: string; text?: string;
	}[];
};

export type ClaudePrompt = {
	instructions: string;

	/** Long text, the same for every call: read from the cache instead of being paid in full each time */
	documentation: string;
	images: IssueImage[];
	text: string;

	/** JSON schema of the answer */
	schema: object;
};

export type ClaudeAnswer = {
	text: string;

	/** Whether Claude ended its answer: it may refuse, or run out of tokens */
	isComplete: boolean;
	stopReason: string;
	tokens: CallTokens;
};

/* eslint-disable camelcase -- names of the fields of the Claude API */
function buildRequestBody({
	model, effort, maxTokens
}: ModelSettings, {
	instructions, documentation, images, text, schema
}: ClaudePrompt): string {
	return JSON.stringify({
		model,
		max_tokens: maxTokens,
		system: [
			{
				type: "text", text: instructions
			},
			{
				type: "text", text: documentation, cache_control: { type: "ephemeral" }
			}
		],
		messages: [
			{
				role: "user",
				content: [
					// Claude reads the images better before the text
					...images.map(({
						mediaType, base64
					}) => ({
						type: "image",
						source: {
							type: "base64", media_type: mediaType, data: base64
						}
					})),
					{
						type: "text", text
					}
				]
			}
		],
		output_config: {
			effort,
			format: {
				type: "json_schema", schema
			}
		}
	});
}
/* eslint-enable camelcase */

/**
 * Call the Claude API, which is paid as soon as it answers
 * @throws Error if it cannot be reached or refuses the call
 */
export async function askClaude(settings: ModelSettings, prompt: ClaudePrompt): Promise<ClaudeAnswer> {
	const response = await fetch(API_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-api-key": botConfig.ANTHROPIC_API_KEY,
			"anthropic-version": API_VERSION
		},
		body: buildRequestBody(settings, prompt),
		signal: AbortSignal.timeout(settings.timeout)
	});
	if (!response.ok) {
		throw new Error(`HTTP status ${response.status}: ${await response.text()}`);
	}
	const {
		content, stop_reason: stopReason, usage
	} = await response.json() as ApiResponse;
	return {
		text: content.find(block => block.type === "text")?.text ?? "",
		isComplete: stopReason === COMPLETE_ANSWER_STOP_REASON,
		stopReason,
		tokens: {
			inputTokens: usage.input_tokens,
			cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
			cacheReadTokens: usage.cache_read_input_tokens ?? 0,
			outputTokens: usage.output_tokens
		}
	};
}
