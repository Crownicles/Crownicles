import {
	describe, expect, it
} from "vitest";
import {
	auroraBandOfKp, craterLoot, grazerPoolShare, grazerWindow, isBandLit, pickDayObject, pickFireballRoad, pickGrazers, pickRendezvous,
	toSkyAsteroid
} from "../../../src/core/sky/SkyPlanning";
import {
	addDays, closestNight, dayKey, isNight, nextNightAfter, nightOfDay
} from "../../../src/core/sky/SkyNights";
import { asteroidName } from "../../../src/core/sky/AsteroidNames";
import { CloseApproach } from "../../../src/core/sky/SkyParsers";
import {
	AURORA_BANDS, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";

function approach(designation: string, date: Date, overrides: Partial<CloseApproach> = {}): CloseApproach {
	return {
		designation, date, distanceLunar: 10, diameterMeters: 20, hazardous: false, ...overrides
	};
}

// Local dates: the game nights follow the clock of the server
const day = new Date(2026, 11, 22);
const at = (hours: number, minutes = 0, dayOffset = 0): Date => {
	const date = addDays(day, dayOffset);
	date.setHours(hours, minutes);
	return date;
};

describe("sky nights", () => {
	it("runs a night from 21:00 to 06:00 of the next day", () => {
		const night = nightOfDay(day);
		expect(night.start).toEqual(at(21));
		expect(night.end).toEqual(at(6, 0, 1));
		expect([at(20, 59), at(21), at(5, 59), at(6)].map(isNight)).toEqual([false, true, true, false]);
	});

	it("finds the night following a moment", () => {
		expect(nextNightAfter(at(12)).start).toEqual(at(21));
		expect(nextNightAfter(at(23)).start).toEqual(at(21, 0, 1));
		expect(nextNightAfter(at(2, 0, 1)).start).toEqual(at(21, 0, 1));
	});

	it("attaches a moment of the morning to the night before", () => {
		expect(dayKey(closestNight(at(3, 0, 1)).day)).toBe("2026-12-22");
		expect(dayKey(closestNight(at(15)).day)).toBe("2026-12-22");
	});
});

describe("asteroid names", () => {
	it("always gives the same name to the same asteroid, with a Celestrin ending", () => {
		expect(asteroidName("2012 XM145")).toBe(asteroidName("2012 XM145"));
		expect(asteroidName("2012 XM145")).not.toBe(asteroidName("2012 XM146"));
		for (const designation of ["433", "2000 FX13", "2019 YZ3", "1036"]) {
			expect(asteroidName(designation)).toMatch(/^[A-Z][a-z]+(um|ine)$/);
		}
	});

	it("rounds the distances told to the players", () => {
		expect(toSkyAsteroid(approach("433", at(22), {
			distanceLunar: 3.14159, diameterMeters: 12.6
		}))).toMatchObject({
			distanceLunar: 3.1, diameterMeters: 13, closeApproach: at(22).getTime()
		});
		expect(toSkyAsteroid(approach("433", at(22), { distanceLunar: 0.4567 })).distanceLunar).toBe(0.46);
	});
});

describe("rendezvous and asteroid of the day", () => {
	it("tells the closest asteroid of the day", () => {
		const approaches = [
			approach("far", at(10), { distanceLunar: 30 }),
			approach("near", at(11), { distanceLunar: 4 }),
			approach("tomorrow", at(11, 0, 1), { distanceLunar: 1 })
		];
		expect(pickDayObject(approaches, day)?.designation).toBe("near");
		expect(pickDayObject([], day)).toBeUndefined();
	});

	it("picks up to two passes of the night, the hazardous ones first, with windows which do not overlap", () => {
		const approaches = [
			approach("daytime", at(15), { distanceLunar: 2 }),
			approach("closest", at(22), { distanceLunar: 3 }),
			approach("overlapping", at(22, 30), { distanceLunar: 4 }),
			approach("hazardous", at(2, 0, 1), {
				distanceLunar: 40, hazardous: true
			}),
			approach("third", at(4, 0, 1), { distanceLunar: 5 }),
			approach("grazer", at(0, 0, 1), { distanceLunar: 0.5 })
		];
		expect(pickRendezvous(approaches, nightOfDay(day)).map(picked => picked.designation)).toEqual(["closest", "hazardous"]);
	});
});

describe("grazers", () => {
	const now = at(12);
	const grazer = (designation: string, days: number): CloseApproach => approach(designation, at(12, 0, days), { distanceLunar: 0.5 });
	const pick = (approaches: CloseApproach[], times: Date[] = [], designations: string[] = []): string[] =>
		pickGrazers(approaches, {
			times: times.map(date => date.getTime()), designations
		}, now).map(picked => picked.designation);

	it("only announces objects closer than the Moon, known two days ahead", () => {
		expect(pick([
			grazer("soon", 1),
			approach("moon", at(12, 0, 3), { distanceLunar: 1.2 }),
			grazer("fine", 3)
		])).toEqual(["fine"]);
	});

	it("keeps five days between two grazers and never three planned ones", () => {
		expect(pick([grazer("a", 3), grazer("b", 7), grazer("c", 8)])).toEqual(["a", "c"]);
		expect(pick([grazer("new", 3)], [at(12, 0, -1)])).toEqual([]);
		expect(pick([grazer("a", 3)], [], ["a"])).toEqual([]);
	});

	it("announces at most three grazers over thirty days", () => {
		const planned = [at(12, 0, -20), at(12, 0, -12), at(12, 0, -5)];
		expect(pick([grazer("fourth", 3)], planned)).toEqual([]);
		expect(pick([grazer("later", 12)], planned)).toEqual(["later"]);
	});

	it("counts the planned grazers after the candidate too", () => {
		expect(pick([grazer("before", 3)], [at(12, 0, 10), at(12, 0, 20), at(12, 0, 28)])).toEqual([]);
	});

	it("feeds the pool more the closer the grazer passes, within its bounds", () => {
		const {
			MIN, MAX
		} = SkyConstants.GRAZER.POOL_SHARE;
		expect(grazerPoolShare(1)).toBeCloseTo(MIN);
		expect(grazerPoolShare(0)).toBeCloseTo(MAX);
		expect(grazerPoolShare(0.5)).toBeCloseTo((MIN + MAX) / 2);
		expect(grazerPoolShare(2)).toBeCloseTo(MIN);
	});

	it("makes the stones vibrate three hours around the pass", () => {
		expect(grazerWindow(at(12).getTime())).toEqual({
			start: at(9), end: at(15)
		});
	});
});

describe("fireballs and auroras", () => {
	it("always drops the same fireball on the same road", () => {
		const links = ["a", "b", "c", "d", "e"];
		expect(pickFireballRoad("2026-10-04 03:14:45", links)).toBe(pickFireballRoad("2026-10-04 03:14:45", links));
		expect(new Set(["1", "2", "3", "4", "5", "6", "7", "8"].map(key => pickFireballRoad(key, links))).size).toBeGreaterThan(1);
	});

	it("fills the crater according to the energy of the impact", () => {
		expect(craterLoot(0.1)).toMatchObject({
			meteoricIron: 1, rareMaterials: 1
		});
		expect(craterLoot(0.2)).toMatchObject({
			meteoricIron: 2, rareMaterials: 1
		});
		expect(craterLoot(4)).toMatchObject({
			meteoricIron: 3, rareMaterials: 2
		});
		expect(craterLoot(30)).toMatchObject({
			meteoricIron: 4, rareMaterials: 3
		});
	});

	it("widens the zone of the aurora with the storm", () => {
		expect([4.67, 5, 6.67, 7, 7.67, 8, 9].map(auroraBandOfKp)).toEqual([
			null,
			AURORA_BANDS.NORTH,
			AURORA_BANDS.NORTH,
			AURORA_BANDS.CELESTRUM,
			AURORA_BANDS.CELESTRUM,
			AURORA_BANDS.CONTINENT,
			AURORA_BANDS.CONTINENT
		]);
	});

	it("lights a place only when the aurora reaches its band", () => {
		expect(isBandLit(AURORA_BANDS.NORTH, AURORA_BANDS.NORTH)).toBe(true);
		expect(isBandLit(AURORA_BANDS.CELESTRUM, AURORA_BANDS.NORTH)).toBe(false);
		expect(isBandLit(AURORA_BANDS.CONTINENT, AURORA_BANDS.CONTINENT)).toBe(true);
		expect(isBandLit(AURORA_BANDS.NONE, AURORA_BANDS.CONTINENT)).toBe(false);
	});
});
