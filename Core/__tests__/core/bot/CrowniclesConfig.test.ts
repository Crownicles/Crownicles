import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { readFileSync } from "fs";
import { loadConfig } from "../../../src/core/bot/CrowniclesConfig";

vi.mock("fs", async importOriginal => {
	const actual = await importOriginal<typeof import("fs")>();
	return {
		...actual, readFileSync: vi.fn(actual.readFileSync)
	};
});

const DEFAULT_CONFIG = readFileSync(`${process.cwd()}/config/config.default.toml`, "utf-8");
const SKY_SECTION = DEFAULT_CONFIG.slice(DEFAULT_CONFIG.indexOf("[sky]"));

describe("loadConfig, key of the sky calendar", () => {
	beforeEach(() => {
		vi.mocked(readFileSync).mockReset();
	});

	it.each([
		["the section is missing, as in a config older than the sky", DEFAULT_CONFIG.replace(SKY_SECTION, ""), "DEMO_KEY"],
		["the key is left empty", DEFAULT_CONFIG, "DEMO_KEY"],
		["the key is set", DEFAULT_CONFIG.replace('nasa_api_key = ""', 'nasa_api_key = "my-key"'), "my-key"]
	])("reads the config when %s", (_case, config, expected) => {
		vi.mocked(readFileSync).mockReturnValue(config);

		expect(loadConfig().NASA_API_KEY).toBe(expected);
	});
});

describe("loadConfig, key of the Claude API", () => {
	it.each([
		["the section is missing, as in a config older than the /ai command", DEFAULT_CONFIG.slice(0, DEFAULT_CONFIG.indexOf("[ai]")), ""],
		["the key is set", DEFAULT_CONFIG.replace('anthropic_api_key = ""', 'anthropic_api_key = "my-key"'), "my-key"]
	])("reads the config when %s", (_case, config, expected) => {
		vi.mocked(readFileSync).mockReturnValue(config);

		expect(loadConfig().ANTHROPIC_API_KEY).toBe(expected);
	});
});

describe("loadConfig, monthly budget of the testers", () => {
	it.each([
		["is 5 dollars by default", DEFAULT_CONFIG.slice(0, DEFAULT_CONFIG.indexOf("[ai]")), 5],
		["can be changed", DEFAULT_CONFIG.replace("monthly_budget = 5", "monthly_budget = 12.5"), 12.5]
	])("%s", (_case, config, expected) => {
		vi.mocked(readFileSync).mockReturnValue(config);

		expect(loadConfig().AI_MONTHLY_BUDGET).toBe(expected);
	});
});
