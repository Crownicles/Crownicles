import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	CrowniclesCoreMetrics, EXTERNAL_API_FAILURE_REASONS, EXTERNAL_APIS
} from "../../../src/core/bot/CrowniclesCoreMetrics";
import { callSkyApi } from "../../../src/core/sky/SkyApi";

const URL_WITH_KEY = "https://api.example.test/GST?api_key=SECRET";

describe("sky API calls", () => {
	let failures: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		vi.spyOn(CrowniclesCoreMetrics, "incrementExternalApiCall").mockImplementation(() => undefined);
		failures = vi.spyOn(CrowniclesCoreMetrics, "incrementExternalApiFailure").mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	function answer(response: () => Promise<Response>): void {
		vi.stubGlobal("fetch", vi.fn(response));
	}

	const parse = (body: unknown): number => {
		const value = (body as { value?: number }).value;
		if (value === undefined) {
			throw new Error("no value");
		}
		return value;
	};

	it("gives the parsed answer", async () => {
		answer(() => Promise.resolve(new Response("{\"value\":3}")));
		await expect(callSkyApi(EXTERNAL_APIS.DONKI, URL_WITH_KEY, parse)).resolves.toBe(3);
		expect(failures).not.toHaveBeenCalled();
	});

	it.each([
		["an HTTP error", () => Promise.resolve(new Response("nope", { status: 503 })), EXTERNAL_API_FAILURE_REASONS.HTTP_STATUS],
		["a broken answer", () => Promise.resolve(new Response("<html>")), EXTERNAL_API_FAILURE_REASONS.INVALID_RESPONSE],
		["an unexpected shape", () => Promise.resolve(new Response("{}")), EXTERNAL_API_FAILURE_REASONS.INVALID_RESPONSE],
		["a timeout", () => Promise.reject(Object.assign(new Error("late"), { name: "TimeoutError" })), EXTERNAL_API_FAILURE_REASONS.TIMEOUT],
		["a network error", () => Promise.reject(new Error("unreachable")), EXTERNAL_API_FAILURE_REASONS.NETWORK]
	])("counts and throws %s", async (_name, response, reason) => {
		answer(response);
		await expect(callSkyApi(EXTERNAL_APIS.DONKI, URL_WITH_KEY, parse)).rejects.toThrow();
		expect(failures).toHaveBeenCalledWith(EXTERNAL_APIS.DONKI, reason);
	});
});
