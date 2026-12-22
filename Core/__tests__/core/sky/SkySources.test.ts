import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../src/core/sky/SkyApi", () => ({ callSkyApi: vi.fn() }));
vi.mock("../../../src/bootstrap", () => ({ botConfig: { NASA_API_KEY: "key" } }));

import { callSkyApi } from "../../../src/core/sky/SkyApi";
import {
	fetchCadDailyApproaches, fetchCadGrazers
} from "../../../src/core/sky/SkySources";

const NOW = new Date(2029, 3, 1, 12, 0);

describe("close approaches from the CAD API", () => {
	const asked: string[] = [];
	let running: number;
	let mostAtOnce: number;

	beforeEach(() => {
		asked.length = 0;
		running = 0;
		mostAtOnce = 0;

		// The hazardous request answers Apophis alone, the other one a harmless asteroid too
		vi.mocked(callSkyApi).mockImplementation(async (_api, url) => {
			asked.push(url);
			mostAtOnce = Math.max(mostAtOnce, ++running);
			await Promise.resolve();
			running--;
			const designations = url.includes("&pha=true") ? ["99942"] : ["99942", "2029 AA"];
			return designations.map(designation => ({
				designation, date: NOW, distanceLunar: 0.1, diameterMeters: 340, hazardous: url.includes("&pha=true")
			}));
		});
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it.each([
		["daily asteroids", fetchCadDailyApproaches],
		["grazers", fetchCadGrazers]
	])("flags the hazardous %s, one request at a time as JPL asks", async (_label, fetch) => {
		const approaches = await fetch(NOW);

		expect(approaches.map(approach => [approach.designation, approach.hazardous])).toEqual([["99942", true], ["2029 AA", false]]);
		expect(asked).toHaveLength(2);
		expect(mostAtOnce).toBe(1);
	});
});
