import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import * as sources from "../../../src/core/sky/SkySources";
import { SkyRefresh } from "../../../src/core/sky/SkyRefresh";
import { Settings } from "../../../src/core/database/game/models/Setting";
import { BlessingManager } from "../../../src/core/blessings/BlessingManager";
import { CrowniclesCoreMetrics } from "../../../src/core/bot/CrowniclesCoreMetrics";
import { MapLinkDataController } from "../../../src/data/MapLink";
import { CloseApproach } from "../../../src/core/sky/SkyParsers";
import {
	AURORA_BANDS, SKY_EVENT_TYPES, SKY_SOURCES, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";
import {
	mockSkyMemory, SkyMemory
} from "./SkyMemory";
import { dayKey } from "../../../src/core/sky/SkyNights";
import { SkyEvents } from "../../../src/core/database/game/models/SkyEvent";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";

vi.mock("../../../src/core/sky/SkySources", () => ({
	fetchNeoWsApproaches: vi.fn(),
	fetchCadDailyApproaches: vi.fn(),
	fetchCadGrazers: vi.fn(),
	fetchFireballs: vi.fn(),
	fetchNoaaKp: vi.fn(),
	fetchDonkiStorms: vi.fn(),
	fetchDonkiForecasts: vi.fn()
}));

vi.mock("../../../../Lib/src/logs/CrowniclesLogger", () => ({
	CrowniclesLogger: {
		error: vi.fn(), errorWithObj: vi.fn(), warn: vi.fn()
	}
}));

const database = vi.hoisted(() => ({ events: [] as unknown[] }));

// The models are not initialized here: a failing transaction takes back the events it planned
vi.mock("../../../../Lib/src/database/ModelUtils", () => ({
	getModelSequelize: () => ({
		transaction: async (body: () => Promise<void>): Promise<void> => {
			const before = database.events.length;
			try {
				await body();
			}
			catch (error) {
				database.events.splice(before);
				throw error;
			}
		}
	})
}));

// Noon, server time, in the middle of a quiet week
const NOW = new Date(2026, 11, 22, 12, 0);

const HOUR = 3_600_000;

const DAY = 24 * HOUR;

function approach(designation: string, date: Date, overrides: Partial<CloseApproach> = {}): CloseApproach {
	return {
		designation, date, distanceLunar: 10, diameterMeters: 20, hazardous: false, ...overrides
	};
}

/**
 * One pass every day at 23:00 for the week to come
 */
const weekOfPasses = Array.from({ length: 8 }, (_unused, index) => approach(`2026 A${index}`, new Date(2026, 11, 22 + index, 23, 0)));

describe("sky calendar refresh", () => {
	let memory: SkyMemory;
	let watchStart: number;
	let historyRecorded: number;
	let contribute: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		memory = mockSkyMemory();
		database.events = memory.events;
		watchStart = NOW.getTime() - DAY;
		SkyRefresh.reset();
		vi.spyOn(Settings.SKY_FIREBALL_WATCH_START, "getValue").mockImplementation(() => Promise.resolve(watchStart));
		vi.spyOn(Settings.SKY_FIREBALL_WATCH_START, "setValue").mockImplementation(value => {
			watchStart = value;
			return Promise.resolve();
		});
		historyRecorded = 1;
		vi.spyOn(Settings.SKY_FIREBALL_HISTORY_RECORDED, "getValue").mockImplementation(() => Promise.resolve(historyRecorded));
		vi.spyOn(Settings.SKY_FIREBALL_HISTORY_RECORDED, "setValue").mockImplementation(value => {
			historyRecorded = value;
			return Promise.resolve();
		});
		vi.spyOn(BlessingManager.getInstance(), "withLockedPool").mockImplementation(change => change({} as never));
		contribute = vi.spyOn(BlessingManager.getInstance(), "contributeFromSky").mockResolvedValue(false);
		vi.spyOn(BlessingManager.getInstance(), "canSkyFeedPool").mockReturnValue(true);
		vi.spyOn(CrowniclesCoreMetrics, "setSkyCalendarDaysAhead").mockImplementation(() => undefined);
		vi.mocked(sources.fetchNeoWsApproaches).mockResolvedValue(weekOfPasses);
		vi.mocked(sources.fetchCadDailyApproaches).mockResolvedValue([]);
		vi.mocked(sources.fetchCadGrazers).mockResolvedValue([]);
		vi.mocked(sources.fetchFireballs).mockResolvedValue([]);
		vi.mocked(sources.fetchNoaaKp).mockResolvedValue([]);
		vi.mocked(sources.fetchDonkiStorms).mockResolvedValue([]);
		vi.mocked(sources.fetchDonkiForecasts).mockResolvedValue([]);
	});

	afterEach(() => {
		vi.clearAllMocks();
		vi.restoreAllMocks();
	});

	const ofType = (type: string): string[] => memory.events.filter(event => event.type === type).map(event => event.externalId);

	it("only plans the nights the data covers whole, the last morning not being fetched yet", async () => {
		await SkyRefresh.run(NOW);
		const nights = new Set(ofType(SKY_EVENT_TYPES.RENDEZVOUS).map(id => id.split("@")[0]));
		expect([...nights]).toEqual([
			"2026-12-22",
			"2026-12-23",
			"2026-12-24",
			"2026-12-25",
			"2026-12-26",
			"2026-12-27"
		]);

		// The next day brings the data of the morning after, and the night is planned then
		await SkyRefresh.run(new Date(NOW.getTime() + DAY));
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).toContain("2026-12-28@2026 A6");
	});

	it("plans a week of asteroids ahead, once", async () => {
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.DAY_OBJECT)).toHaveLength(SkyConstants.CALENDAR_DAYS);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).toContain("2026-12-22@2026 A0");
		expect(CrowniclesCoreMetrics.setSkyCalendarDaysAhead).toHaveBeenLastCalledWith(SkyConstants.CALENDAR_DAYS);

		await SkyRefresh.run(new Date(NOW.getTime() + 600_000));
		expect(sources.fetchNeoWsApproaches).toHaveBeenCalledTimes(1);
		expect(sources.fetchCadGrazers).toHaveBeenCalledTimes(1);
	});

	it("plans the whole week again when a night fails to be saved", async () => {
		const plan = vi.mocked(SkyEvents.planIfAbsent);
		const planInMemory = plan.getMockImplementation()!;
		plan.mockImplementation(event => event.externalId.startsWith("2026-12-24@")
			? Promise.reject(new Error("database"))
			: planInMemory(event));
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.DAY_OBJECT)).toEqual([]);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).toEqual([]);

		plan.mockImplementation(planInMemory);
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.DAY_OBJECT)).toHaveLength(SkyConstants.CALENDAR_DAYS);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).toContain("2026-12-24@2026 A2");
	});

	it("leaves the share of a grazer to the next day when an offering fills the pool first", async () => {
		const grazer = memory.add(SKY_EVENT_TYPES.GRAZER, {
			asteroid: {
				name: "Testum", distanceLunar: 0.5, diameterMeters: 5, hazardous: false, closeApproach: NOW.getTime() - HOUR
			}
		}, { start: new Date(NOW.getTime() - 4 * HOUR) });
		vi.spyOn(BlessingManager.getInstance(), "canSkyFeedPool").mockReturnValueOnce(true).mockReturnValue(false);
		await SkyRefresh.run(NOW);
		expect(contribute).not.toHaveBeenCalled();
		expect(grazer.contributedAt).toBeNull();
	});

	it("keeps the announced events when every source fails", async () => {
		await SkyRefresh.run(NOW);
		const planned = memory.events.length;
		for (const source of [sources.fetchNeoWsApproaches, sources.fetchCadDailyApproaches, sources.fetchFireballs]) {
			vi.mocked(source).mockRejectedValue(new Error("down"));
		}
		await SkyRefresh.run(new Date(NOW.getTime() + DAY));
		expect(memory.events.length).toBeGreaterThanOrEqual(planned);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).toContain("2026-12-22@2026 A0");
	});

	it("falls back to the CAD API when NeoWs fails", async () => {
		vi.mocked(sources.fetchNeoWsApproaches).mockRejectedValue(new Error("down"));
		vi.mocked(sources.fetchCadDailyApproaches).mockResolvedValue(weekOfPasses);
		await SkyRefresh.run(NOW);
		expect(memory.events.find(event => event.type === SKY_EVENT_TYPES.DAY_OBJECT)?.source).toBe(SKY_SOURCES.CAD);
	});

	it("invents nothing when nothing is known", async () => {
		vi.mocked(sources.fetchNeoWsApproaches).mockRejectedValue(new Error("down"));
		vi.mocked(sources.fetchCadDailyApproaches).mockRejectedValue(new Error("down"));
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.DAY_OBJECT)).toEqual([]);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).toEqual([]);
		expect(CrowniclesCoreMetrics.setSkyCalendarDaysAhead).toHaveBeenLastCalledWith(0);
	});

	it("announces the grazers from NeoWs when the CAD API fails, and never removes one", async () => {
		const first = approach("2026 WZ4", new Date(NOW.getTime() + 3 * DAY), { distanceLunar: 0.5 });
		vi.mocked(sources.fetchCadGrazers).mockResolvedValueOnce([first]);
		await SkyRefresh.run(NOW);
		const closer = approach("2026 XA", new Date(first.date.getTime() + DAY), { distanceLunar: 0.1 });
		vi.mocked(sources.fetchCadGrazers).mockRejectedValue(new Error("down"));
		vi.mocked(sources.fetchNeoWsApproaches).mockResolvedValue([closer]);
		SkyRefresh.reset();
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.GRAZER)).toEqual(["2026 WZ4@2026-12-25"]);
	});

	it("feeds the pool once with a grazer, at its closest approach, a blessing delaying it", async () => {
		memory.add(SKY_EVENT_TYPES.GRAZER, {
			asteroid: {
				name: "Testum", distanceLunar: 0.5, diameterMeters: 5, hazardous: false, closeApproach: NOW.getTime() - HOUR
			}
		}, { start: new Date(NOW.getTime() - 4 * HOUR) });
		vi.spyOn(BlessingManager.getInstance(), "canSkyFeedPool").mockReturnValueOnce(false);
		await SkyRefresh.run(NOW);
		expect(contribute).not.toHaveBeenCalled();
		await SkyRefresh.run(NOW);
		await SkyRefresh.run(NOW);
		expect(contribute).toHaveBeenCalledTimes(1);
		expect(contribute.mock.calls[0][0]).toMatchObject({ distanceLunar: 0.5 });
	});

	describe("fireballs", () => {
		const record = (id: string, date: Date): { id: string; date: Date; impactEnergy: number } => ({
			id, date, impactEnergy: 0.2
		});

		it("keeps the fireballs known when the watch begins as already fallen", async () => {
			watchStart = 0;
			historyRecorded = 0;
			vi.mocked(sources.fetchFireballs).mockResolvedValue([record("old", new Date(NOW.getTime() - 10 * DAY))]);
			await SkyRefresh.run(NOW);
			expect(watchStart).toBe(NOW.getTime());
			const [fireball] = memory.events.filter(event => event.type === SKY_EVENT_TYPES.FIREBALL);
			expect(fireball.endDate).toEqual(fireball.startDate);
		});

		it("drops a new fireball on a road of the main continent for a day", async () => {
			vi.mocked(sources.fetchFireballs).mockResolvedValue([record("new", new Date(NOW.getTime() - 3 * DAY))]);
			await SkyRefresh.run(NOW);
			await SkyRefresh.run(new Date(NOW.getTime() + HOUR));
			const fireballs = memory.events.filter(event => event.type === SKY_EVENT_TYPES.FIREBALL);
			expect(fireballs).toHaveLength(1);
			expect(fireballs[0].startDate).toEqual(NOW);
			expect(fireballs[0].endDate.getTime() - NOW.getTime()).toBe(DAY);
			const {
				startMapId, endMapId
			} = fireballs[0].getPayload<typeof SKY_EVENT_TYPES.FIREBALL>();
			expect(MapLinkDataController.instance.getLinksOfMainContinent().some(link => link.startMap === startMapId && link.endMap === endMapId)).toBe(true);
		});

		it("drops one of its own after a month without any", async () => {
			watchStart = NOW.getTime() - (SkyConstants.FIREBALL.DROUGHT_DAYS + 1) * DAY;
			await SkyRefresh.run(NOW);
			await SkyRefresh.run(new Date(NOW.getTime() + 600_000));
			const fireballs = memory.events.filter(event => event.type === SKY_EVENT_TYPES.FIREBALL);
			expect(fireballs).toHaveLength(1);
			expect(fireballs[0].source).toBe(SKY_SOURCES.FALLBACK);
			expect(fireballs[0].startDate.getTime()).toBeGreaterThanOrEqual(NOW.getTime());
			expect(fireballs[0].startDate.getTime()).toBeLessThan(NOW.getTime() + DAY);
		});

		it("counts the drought from the first day, even with the service down since then", async () => {
			watchStart = 0;
			historyRecorded = 0;
			vi.mocked(sources.fetchFireballs).mockRejectedValue(new Error("down"));
			await SkyRefresh.run(NOW);
			expect(watchStart).toBe(NOW.getTime());
			expect(ofType(SKY_EVENT_TYPES.FIREBALL)).toEqual([]);

			await SkyRefresh.run(new Date(NOW.getTime() + SkyConstants.FIREBALL.DROUGHT_DAYS * DAY));
			expect(memory.events.filter(event => event.type === SKY_EVENT_TYPES.FIREBALL).map(event => event.source)).toEqual([SKY_SOURCES.FALLBACK]);
		});
	});

	describe("auroras", () => {
		const measure = (kp: number, hoursAgo: number): { date: Date; kp: number } => ({
			date: new Date(NOW.getTime() - hoursAgo * HOUR), kp
		});

		it("lights the night following a storm, a stronger one widening it", async () => {
			vi.mocked(sources.fetchNoaaKp).mockResolvedValue([measure(5.33, 3), measure(4, 2)]);
			await SkyRefresh.run(NOW);
			vi.mocked(sources.fetchNoaaKp).mockResolvedValue([measure(7.33, 1), measure(5, 0)]);
			await SkyRefresh.run(NOW);
			const [aurora, ...others] = memory.events.filter(event => event.type === SKY_EVENT_TYPES.AURORA);
			expect(others).toEqual([]);
			expect(aurora.startDate).toEqual(new Date(2026, 11, 22, 21, 0));
			expect(aurora.getPayload<typeof SKY_EVENT_TYPES.AURORA>()).toEqual({
				kp: 7.33, band: AURORA_BANDS.CELESTRUM
			});
		});

		it("falls back to the storms of DONKI, and ignores the nights already over", async () => {
			vi.mocked(sources.fetchNoaaKp).mockRejectedValue(new Error("down"));
			vi.mocked(sources.fetchDonkiStorms).mockResolvedValue([measure(8, 72), measure(6, 1)]);
			await SkyRefresh.run(NOW);
			expect(ofType(SKY_EVENT_TYPES.AURORA)).toEqual(["2026-12-22"]);
		});

		it("announces the auroras the storms on their way may bring", async () => {
			vi.mocked(sources.fetchDonkiForecasts).mockResolvedValue([
				{
					arrival: new Date(NOW.getTime() + DAY), kp: 6
				},
				{
					arrival: new Date(NOW.getTime() + 2 * DAY), kp: 3
				},
				{
					arrival: new Date(NOW.getTime() + 5 * DAY), kp: 8
				}
			]);
			await SkyRefresh.run(NOW);
			expect(ofType(SKY_EVENT_TYPES.AURORA_FORECAST)).toEqual(["2026-12-23"]);
		});
	});

	// The forecast names the night the storm will light once measured: the first one starting after its arrival
	it.each([
		[new Date(2026, 11, 23, 14, 0), "2026-12-23"],
		[new Date(2026, 11, 23, 23, 0), "2026-12-24"],
		[new Date(2026, 11, 24, 3, 0), "2026-12-24"]
	])("forecasts for a storm arriving on %s the night its aurora will light: %s", async (arrival, day) => {
		vi.mocked(sources.fetchDonkiForecasts).mockResolvedValue([{
			arrival, kp: 7
		}]);
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.AURORA_FORECAST)).toEqual([day]);

		vi.mocked(sources.fetchNoaaKp).mockResolvedValue([{
			date: arrival, kp: 7
		}]);
		await SkyRefresh.run(arrival);
		expect(ofType(SKY_EVENT_TYPES.AURORA)).toEqual([day]);
	});

	it("adds the full moons and eclipses of the week", async () => {
		await SkyRefresh.run(new Date(2027, 1, 18, 12, 0));
		expect(ofType(SKY_EVENT_TYPES.FULL_MOON)).toEqual(["2027-02-20"]);
		// The eclipse peaks around 23:00 UTC: its date depends on the clock of the server
		expect(ofType(SKY_EVENT_TYPES.ECLIPSE)).toEqual([`moon-${dayKey(new Date(Date.UTC(2027, 1, 20, 23, 13)))}`]);
	});

	it("opens each window around the moment of the sky, and tells what it holds", async () => {
		const pass = new Date(2026, 11, 22, 23, 0);
		const grazer = approach("2026 WZ4", new Date(NOW.getTime() + 3 * DAY), { distanceLunar: 0.5 });
		vi.mocked(sources.fetchCadGrazers).mockResolvedValue([grazer]);
		await SkyRefresh.run(NOW);

		const event = (type: string, prefix = ""): typeof memory.events[number] =>
			memory.events.find(candidate => candidate.type === type && candidate.externalId.startsWith(prefix))!;
		const rendezvous = event(SKY_EVENT_TYPES.RENDEZVOUS, "2026-12-22@");
		expect([rendezvous.startDate, rendezvous.endDate]).toEqual([new Date(2026, 11, 22, 22, 15), new Date(2026, 11, 22, 23, 45)]);
		expect(rendezvous.getPayload<typeof SKY_EVENT_TYPES.RENDEZVOUS>().asteroid.closeApproach).toBe(pass.getTime());
		expect(event(SKY_EVENT_TYPES.DAY_OBJECT).getPayload<typeof SKY_EVENT_TYPES.DAY_OBJECT>().asteroid.closeApproach).toBe(pass.getTime());

		const vibration = event(SKY_EVENT_TYPES.GRAZER);
		expect(vibration.endDate.getTime() - vibration.startDate.getTime()).toBe(6 * HOUR);
		expect(vibration.getPayload<typeof SKY_EVENT_TYPES.GRAZER>().asteroid.distanceLunar).toBe(0.5);
	});

	it("frames the full moon with its night and the eclipse around its peak", async () => {
		await SkyRefresh.run(new Date(2027, 1, 18, 12, 0));
		const fullMoon = memory.events.find(event => event.type === SKY_EVENT_TYPES.FULL_MOON)!;
		expect([fullMoon.startDate.getHours(), fullMoon.endDate.getHours()]).toEqual([21, 6]);
		expect(fullMoon.getPayload<typeof SKY_EVENT_TYPES.FULL_MOON>().peak).toBeGreaterThan(0);

		const eclipse = memory.events.find(event => event.type === SKY_EVENT_TYPES.ECLIPSE)!;
		const {
			peak, body, kind
		} = eclipse.getPayload<typeof SKY_EVENT_TYPES.ECLIPSE>();
		expect({
			body, kind
		}).toEqual({
			body: "moon", kind: "penumbral"
		});
		expect([peak - eclipse.startDate.getTime(), eclipse.endDate.getTime() - peak]).toEqual([2 * HOUR, 2 * HOUR]);
	});

	it("skips a night already over and keeps an announced one", async () => {
		// At 07:00 the night of the day before is over: it gets no rendezvous
		const morning = new Date(2026, 11, 23, 7, 0);
		vi.mocked(sources.fetchNeoWsApproaches).mockResolvedValue([approach("late", new Date(2026, 11, 23, 2, 0)), ...weekOfPasses]);
		await SkyRefresh.run(morning);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS).filter(id => id.startsWith("2026-12-22@"))).toEqual([]);

		// A night already announced does not gain passes discovered later
		memory.events.splice(memory.events.findIndex(event => event.type === SKY_EVENT_TYPES.DAY_OBJECT), 1);
		vi.mocked(sources.fetchNeoWsApproaches).mockResolvedValue([approach("newcomer", new Date(2026, 11, 23, 22, 0), { distanceLunar: 2 }), ...weekOfPasses]);
		await SkyRefresh.run(morning);
		expect(ofType(SKY_EVENT_TYPES.RENDEZVOUS)).not.toContain("2026-12-23@newcomer");
	});

	it.each([
		[-1, false],
		[HOUR, true],
		[SkyConstants.GRAZER.POOL_CONTRIBUTION_DELAY_HOURS * HOUR + 1, false]
	])("feeds the pool %d ms after the closest approach: %s", async (elapsed, fed) => {
		memory.add(SKY_EVENT_TYPES.GRAZER, {
			asteroid: {
				name: "Testum", distanceLunar: 0.5, diameterMeters: 5, hazardous: false, closeApproach: NOW.getTime() - elapsed
			}
		}, { start: new Date(NOW.getTime() - 4 * HOUR) });
		await SkyRefresh.run(NOW);
		expect(contribute).toHaveBeenCalledTimes(fed ? 1 : 0);
	});

	it.each([
		[SkyConstants.AURORA.MIN_KP, 0, true],
		[SkyConstants.AURORA.MIN_KP - 0.1, DAY, false],
		[9, -1, false],
		[9, SkyConstants.AURORA.FORECAST_DAYS * DAY + 1, false]
	])("forecasts an aurora for a storm of Kp %d arriving in %d ms: %s", async (kp, delay, announced) => {
		vi.mocked(sources.fetchDonkiForecasts).mockResolvedValue([{
			arrival: new Date(NOW.getTime() + delay), kp
		}]);
		await SkyRefresh.run(NOW);
		expect(ofType(SKY_EVENT_TYPES.AURORA_FORECAST)).toHaveLength(announced ? 1 : 0);
	});

	it("keeps a weaker measure from shrinking the zone of an aurora", async () => {
		vi.mocked(sources.fetchNoaaKp).mockResolvedValue([
			{
				date: NOW, kp: 8
			},
			{
				date: NOW, kp: 5
			}
		]);
		await SkyRefresh.run(NOW);
		const aurora = memory.events.find(event => event.type === SKY_EVENT_TYPES.AURORA)!;
		expect(aurora.getPayload<typeof SKY_EVENT_TYPES.AURORA>().band).toBe(AURORA_BANDS.CONTINENT);
	});

	it("only alerts when the calendar holds less than two days", async () => {
		await SkyRefresh.run(NOW);
		expect(CrowniclesLogger.error).not.toHaveBeenCalled();
		memory.events.length = 0;
		vi.mocked(sources.fetchNeoWsApproaches).mockResolvedValue(weekOfPasses.slice(0, 1));
		await SkyRefresh.run(NOW);
		expect(CrowniclesCoreMetrics.setSkyCalendarDaysAhead).toHaveBeenLastCalledWith(1);
		expect(CrowniclesLogger.error).toHaveBeenCalledWith(expect.stringContaining("1 days"));
	});

	it("never runs twice at the same time", async () => {
		await Promise.all([SkyRefresh.run(NOW), SkyRefresh.run(NOW)]);
		expect(sources.fetchNoaaKp).toHaveBeenCalledTimes(1);
	});

	it("asks the slow sources again after a few hours only", async () => {
		await SkyRefresh.run(NOW);
		await SkyRefresh.run(new Date(NOW.getTime() + SkyConstants.SLOW_REFRESH_HOURS * HOUR - 1));
		expect(sources.fetchDonkiForecasts).toHaveBeenCalledTimes(1);
		await SkyRefresh.run(new Date(NOW.getTime() + SkyConstants.SLOW_REFRESH_HOURS * HOUR));
		expect(sources.fetchDonkiForecasts).toHaveBeenCalledTimes(2);
		expect(sources.fetchNoaaKp).toHaveBeenCalledTimes(3);
	});

	it("never skips the other steps when one fails", async () => {
		vi.spyOn(Settings.SKY_FIREBALL_WATCH_START, "getValue").mockRejectedValue(new Error("database"));
		await SkyRefresh.run(NOW);
		expect(CrowniclesCoreMetrics.setSkyCalendarDaysAhead).toHaveBeenCalled();
	});
});
