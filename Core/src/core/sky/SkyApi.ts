import {
	asSeconds, Millisecond
} from "../../../../Lib/src/types/TimeTypes";
import { secondsToMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	CrowniclesCoreMetrics, EXTERNAL_API_FAILURE_REASONS, ExternalApiFailureReason, ExternalApiName
} from "../bot/CrowniclesCoreMetrics";

const REQUEST_TIMEOUT: Millisecond = secondsToMilliseconds(asSeconds(20));

const TIMEOUT_ERROR_NAME = "TimeoutError";

class SkyApiError extends Error {
	constructor(public readonly reason: ExternalApiFailureReason, message: string) {
		super(message);
	}
}

async function readJson(url: string): Promise<unknown> {
	const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
	if (!response.ok) {
		await response.body?.cancel();
		throw new SkyApiError(EXTERNAL_API_FAILURE_REASONS.HTTP_STATUS, `HTTP status ${response.status}`);
	}
	const body = await response.text();
	try {
		return JSON.parse(body) as unknown;
	}
	catch {
		throw new SkyApiError(EXTERNAL_API_FAILURE_REASONS.INVALID_RESPONSE, "The answer is not JSON");
	}
}

function getFailureReason(error: unknown): ExternalApiFailureReason {
	if (error instanceof SkyApiError) {
		return error.reason;
	}
	return error instanceof Error && error.name === TIMEOUT_ERROR_NAME
		? EXTERNAL_API_FAILURE_REASONS.TIMEOUT
		: EXTERNAL_API_FAILURE_REASONS.NETWORK;
}

/**
 * Call an API of the sky and parse its answer. A failure is counted and logged, then thrown to the caller
 * @param api - API called, for the metrics
 * @param url - Address called, never logged: it may hold a key
 * @param parse - Turns the answer into its domain data, throwing on an unexpected shape
 */
export async function callSkyApi<T>(api: ExternalApiName, url: string, parse: (answer: unknown) => T): Promise<T> {
	CrowniclesCoreMetrics.incrementExternalApiCall(api);
	try {
		const answer = await readJson(url);
		try {
			return parse(answer);
		}
		catch (error) {
			throw new SkyApiError(EXTERNAL_API_FAILURE_REASONS.INVALID_RESPONSE, `Unexpected answer: ${String(error)}`);
		}
	}
	catch (error) {
		const reason = getFailureReason(error);
		CrowniclesCoreMetrics.incrementExternalApiFailure(api, reason);
		CrowniclesLogger.warn(`Sky API ${api} failed (${reason}): ${error instanceof Error ? error.message : String(error)}`);
		throw error;
	}
}
