import {
	describe, expect, it
} from "vitest";
import {
	findEclipses, findFullMoons, getMoonPhase
} from "../../../src/core/sky/SkyAstronomy";

const utc = (year: number, month: number, day: number, hours = 0): Date => new Date(Date.UTC(year, month - 1, day, hours));

describe("sky astronomy", () => {
	it.each([
		["2027-01-07T21:00:00Z", "newMoon"],
		["2027-01-12T00:00:00Z", "waxingCrescent"],
		["2027-01-15T21:00:00Z", "firstQuarter"],
		["2027-01-19T12:00:00Z", "waxingGibbous"],
		["2027-01-22T12:00:00Z", "fullMoon"],
		["2027-01-26T12:00:00Z", "waningGibbous"],
		["2027-01-29T11:00:00Z", "lastQuarter"],
		["2027-02-02T12:00:00Z", "waningCrescent"]
	])("gives the phase the Moon has on %s: %s", (date, phase) => {
		expect(getMoonPhase(new Date(date))).toBe(phase);
	});

	it("finds each full moon once, the days being those of the sky", () => {
		expect(findFullMoons(utc(2027, 1, 1), utc(2027, 4, 1)).map(date => date.toISOString().slice(0, 10))).toEqual([
			"2027-01-22",
			"2027-02-20",
			"2027-03-22"
		]);
	});

	it("announces the next full moon even when it is tonight", () => {
		expect(findFullMoons(utc(2027, 1, 22), utc(2027, 1, 30))).toHaveLength(1);
	});

	it("lists the eclipses of 2027", () => {
		expect(findEclipses(utc(2027, 1, 1), utc(2028, 1, 1)).map(({
			body, kind, peak
		}) => [body, kind, peak.toISOString().slice(0, 10)])).toEqual([
			["sun", "annular", "2027-02-06"],
			["moon", "penumbral", "2027-02-20"],
			["moon", "penumbral", "2027-07-18"],
			["sun", "total", "2027-08-02"],
			["moon", "penumbral", "2027-08-17"]
		]);
	});
});
