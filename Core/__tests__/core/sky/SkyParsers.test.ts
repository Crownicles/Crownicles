import {
	describe, expect, it
} from "vitest";
import {
	designationOfName, parseCloseApproaches, parseDonkiForecasts, parseDonkiStorms, parseFireballs, parseNeoWsFeed, parseNoaaKp
} from "../../../src/core/sky/SkyParsers";

const neoWsObject = {
	name: "433 Eros (A898 PA)",
	is_potentially_hazardous_asteroid: true,
	estimated_diameter: {
		meters: {
			estimated_diameter_min: 100, estimated_diameter_max: 300
		}
	},
	close_approach_data: [
		{
			orbiting_body: "Earth",
			epoch_date_close_approach: Date.UTC(2026, 11, 22, 23, 9),
			miss_distance: { lunar: "170.7664371467" }
		},
		{
			orbiting_body: "Merc",
			epoch_date_close_approach: Date.UTC(2026, 11, 22, 1, 0),
			miss_distance: { lunar: "3" }
		}
	]
};

describe("sky API answers", () => {
	it("reads the designation of an asteroid the same way as the CAD API writes it", () => {
		expect(designationOfName("433 Eros (A898 PA)")).toBe("433");
		expect(designationOfName("(2000 FX13)")).toBe("2000 FX13");
		expect(designationOfName("Testor")).toBe("Testor");
	});

	it("keeps the approaches of the Earth of a NeoWs feed", () => {
		expect(parseNeoWsFeed({ near_earth_objects: { "2026-12-22": [neoWsObject] } })).toEqual([
			{
				designation: "433",
				distanceLunar: 170.7664371467,
				diameterMeters: 200,
				hazardous: true,
				date: new Date(Date.UTC(2026, 11, 22, 23, 9))
			}
		]);
	});

	it.each([
		[{}],
		[{ near_earth_objects: { "2026-12-22": {} } }],
		[{
			near_earth_objects: {
				"2026-12-22": [
					{
						...neoWsObject, close_approach_data: [
							{
								orbiting_body: "Earth", epoch_date_close_approach: 0, miss_distance: { lunar: "far" }
							}
						]
					}
				]
			}
		}]
	])("refuses a NeoWs feed it does not understand: %j", answer => {
		expect(() => parseNeoWsFeed(answer)).toThrow();
	});

	it("converts the astronomical units and magnitudes of the CAD API", () => {
		const [approach] = parseCloseApproaches({
			count: 1,
			fields: [
				"des",
				"cd",
				"dist",
				"h"
			],
			data: [
				[
					"2019 YZ3",
					"2026-Dec-25 19:16",
					"0.00256955529",
					"22"
				]
			]
		}, true);
		expect(approach.designation).toBe("2019 YZ3");
		expect(approach.distanceLunar).toBeCloseTo(1, 5);
		expect(approach.date).toEqual(new Date(Date.UTC(2026, 11, 25, 19, 16)));
		expect(approach.hazardous).toBe(true);

		// An asteroid of magnitude 22 is about 140 meters wide
		expect(Math.round(approach.diameterMeters)).toBe(141);
	});

	it("reads an empty JPL answer, which has no field at all", () => {
		expect(parseCloseApproaches({ count: 0 })).toEqual([]);
		expect(parseFireballs({ count: "0" })).toEqual([]);
	});

	it.each([
		["2026-13-25 19:16"],
		["2026-Foo-25 19:16"]
	])("refuses the CAD date %s", date => {
		expect(() => parseCloseApproaches({
			count: 1, fields: [
				"des",
				"cd",
				"dist",
				"h"
			], data: [
				[
					"x",
					date,
					"1",
					"20"
				]
			]
		})).toThrow("Unexpected CAD date");
	});

	it("reads the fireballs with their UTC date and impact energy", () => {
		expect(parseFireballs({
			count: "1",
			fields: [
				"date",
				"energy",
				"impact-e",
				"lat"
			],
			data: [
				[
					"2026-10-04 03:14:45",
					"5.4",
					"0.18",
					"41.8"
				]
			]
		})).toEqual([
			{
				id: "2026-10-04 03:14:45", date: new Date(Date.UTC(2026, 9, 4, 3, 14, 45)), impactEnergy: 0.18
			}
		]);
	});

	it("refuses a fireball without impact energy", () => {
		expect(() => parseFireballs({
			count: "1", fields: [
				"date",
				"impact-e"
			], data: [
				[
					"2026-10-04 03:14:45",
					null
				]
			]
		})).toThrow("Not a number");
	});

	it("leaves out the objects without a known magnitude, which have no size", () => {
		const row = (des: string, h: string | null): unknown[] => [
			des,
			"2026-Dec-25 19:16",
			"0.001",
			h
		];
		expect(parseCloseApproaches({
			count: 2, fields: [
				"des",
				"cd",
				"dist",
				"h"
			], data: [row("sizeless", null), row("sized", "22")]
		}).map(approach => approach.designation)).toEqual(["sized"]);
	});

	it("reads the K indexes measured by NOAA and listed by DONKI", () => {
		expect(parseNoaaKp([{
			time_tag: "2026-12-15T03:00:00", Kp: 3.33
		}])).toEqual([{
			date: new Date(Date.UTC(2026, 11, 15, 3)), kp: 3.33
		}]);
		expect(parseDonkiStorms([{
			allKpIndex: [{
				observedTime: "2026-07-04T06:00Z", kpIndex: 7.33
			}]
		}])).toEqual([{
			date: new Date(Date.UTC(2026, 6, 4, 6)), kp: 7.33
		}]);
		expect(() => parseNoaaKp({})).toThrow("Not a list");
		expect(() => parseNoaaKp([{
			time_tag: "yesterday", Kp: 1
		}])).toThrow("Not a date");
	});

	it("keeps the solar storms predicted to reach the Earth", () => {
		const simulation = {
			estimatedShockArrivalTime: "2026-07-03T03:34Z", kp_18: null, kp_90: 5, kp_135: 7, kp_180: 6
		};
		expect(parseDonkiForecasts([
			simulation,
			{
				...simulation, estimatedShockArrivalTime: null
			},
			{
				...simulation, kp_90: null, kp_135: null, kp_180: null
			}
		])).toEqual([{
			arrival: new Date(Date.UTC(2026, 6, 3, 3, 34)), kp: 7
		}]);
	});
});
