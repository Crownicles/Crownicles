/*
 * Background task filling the sky calendar ahead of time and following the phenomena measured live. Player actions only
 * read the calendar: they never wait for an external service
 */
import {
	SkyEvent, SkyEvents
} from "../database/game/models/SkyEvent";
import { Settings } from "../database/game/models/Setting";
import { MapLinkDataController } from "../../data/MapLink";
import { BlessingManager } from "../blessings/BlessingManager";
import { CrowniclesCoreMetrics } from "../bot/CrowniclesCoreMetrics";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	SKY_EVENT_TYPES, SKY_SOURCES, SkyConstants, SkySource
} from "../../../../Lib/src/constants/SkyConstants";
import {
	daysToMilliseconds, hoursToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import { asDays } from "../../../../Lib/src/types/TimeTypes";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import {
	fetchCadDailyApproaches, fetchCadGrazers, fetchDonkiForecasts, fetchDonkiStorms, fetchFireballs, fetchNeoWsApproaches, fetchNoaaKp
} from "./SkySources";
import {
	CloseApproach, FireballRecord, KpMeasure, SolarStormForecast
} from "./SkyParsers";
import {
	addDays, closestNight, dayKey, isNight, nextNightAfter, nightOfDay, startOfDay
} from "./SkyNights";
import {
	auroraBandOfKp, grazerWindow, pickDayObject, pickFireballRoad, pickGrazers, pickRendezvous, toSkyAsteroid
} from "./SkyPlanning";
import {
	findEclipses, findFullMoons
} from "./SkyAstronomy";
import { getModelSequelize } from "../../../../Lib/src/database/ModelUtils";
import { SkyAsteroid } from "../../../../Lib/src/types/SkyEvent";

/** Sources asked a few times a day only, the others are followed at each run */
const SLOW_REFRESH_INTERVAL = hoursToMilliseconds(SkyConstants.SLOW_REFRESH_HOURS);

type FetchedApproaches = {
	approaches: CloseApproach[];
	source: SkySource;
};

/**
 * Data of the primary source, else of the fallback one, null when both fail
 */
async function fetchWithFallback<T>(
	primary: {
		fetch: () => Promise<T>; source: SkySource;
	},
	fallback: {
		fetch: () => Promise<T>; source: SkySource;
	}
): Promise<{
	data: T; source: SkySource;
} | null> {
	for (const attempt of [primary, fallback]) {
		try {
			return {
				data: await attempt.fetch(), source: attempt.source
			};
		}
		catch {
			// Already counted and logged: the next source is tried
		}
	}
	return null;
}

/**
 * Days of the calendar, from today
 */
function calendarDays(now: Date): Date[] {
	return Array.from({ length: SkyConstants.CALENDAR_DAYS }, (_unused, index) => addDays(startOfDay(now), index));
}

async function areDayObjectsPlanned(now: Date): Promise<boolean> {
	const planned = await Promise.all(calendarDays(now).map(day => SkyEvents.getByExternalId(SKY_EVENT_TYPES.DAY_OBJECT, dayKey(day))));
	return planned.every(event => event !== null);
}

async function planDayObject(day: Date, fetched: FetchedApproaches): Promise<void> {
	const dayObject = pickDayObject(fetched.approaches, day);
	if (!dayObject) {
		return;
	}
	await SkyEvents.planIfAbsent({
		type: SKY_EVENT_TYPES.DAY_OBJECT,
		externalId: dayKey(day),
		startDate: day,
		endDate: addDays(day, 1),
		payload: { asteroid: toSkyAsteroid(dayObject) },
		source: fetched.source
	});
}

/**
 * Plan the rendezvous of a night, unless it already has some: an announced rendezvous never changes
 */
async function planNight(day: Date, fetched: FetchedApproaches, now: Date): Promise<void> {
	const night = nightOfDay(day);
	const nightKey = dayKey(night.day);
	if (night.end <= now || await SkyEvents.existsWithExternalIdPrefix(SKY_EVENT_TYPES.RENDEZVOUS, `${nightKey}@`)) {
		return;
	}
	const halfWindow = SkyConstants.RENDEZVOUS.HALF_WINDOW_MINUTES;
	for (const approach of pickRendezvous(fetched.approaches, night)) {
		const startDate = new Date(approach.date);
		startDate.setMinutes(startDate.getMinutes() - halfWindow);
		const endDate = new Date(approach.date);
		endDate.setMinutes(endDate.getMinutes() + halfWindow);
		await SkyEvents.planIfAbsent({
			type: SKY_EVENT_TYPES.RENDEZVOUS,
			externalId: `${nightKey}@${approach.designation}`,
			startDate,
			endDate,
			payload: { asteroid: toSkyAsteroid(approach) },
			source: fetched.source
		});
	}
}

/**
 * Fill the daily asteroids and the night rendezvous from NeoWs, or from the CAD API when NeoWs fails
 */
async function refreshAsteroids(now: Date): Promise<void> {
	if (await areDayObjectsPlanned(now)) {
		return;
	}
	const fetched = await fetchWithFallback(
		{
			fetch: () => fetchNeoWsApproaches(now), source: SKY_SOURCES.NEO_WS
		},
		{
			fetch: () => fetchCadDailyApproaches(now), source: SKY_SOURCES.CAD
		}
	);
	if (!fetched) {
		return;
	}
	const approaches = {
		approaches: fetched.data, source: fetched.source
	};
	const days = calendarDays(now);
	for (const day of days) {
		await planDayObject(day, approaches);
	}

	/*
	 * The night of the last day ends on the morning after it, which the data may not reach yet: the sources give UTC days.
	 * An announced night never changes, so it is only planned once the data covers it whole
	 */
	for (const day of days.slice(0, -1)) {
		await planNight(day, approaches, now);
	}
}

/**
 * Announce the grazers to come, from the CAD API, or from NeoWs which sees fewer of them
 */
async function refreshGrazers(now: Date): Promise<void> {
	const fetched = await fetchWithFallback(
		{
			fetch: () => fetchCadGrazers(now), source: SKY_SOURCES.CAD
		},
		{
			fetch: () => fetchNeoWsApproaches(now), source: SKY_SOURCES.NEO_WS
		}
	);
	if (!fetched) {
		return;
	}
	const since = new Date(now.getTime() - daysToMilliseconds(asDays(SkyConstants.GRAZER.ROLLING_DAYS)));
	const planned = await SkyEvents.getSince(SKY_EVENT_TYPES.GRAZER, since);
	const grazers = pickGrazers(fetched.data, {
		times: planned.map(event => event.getPayload<typeof SKY_EVENT_TYPES.GRAZER>().asteroid.closeApproach),
		designations: planned.map(event => event.externalId.split("@")[0])
	}, now);
	for (const grazer of grazers) {
		const window = grazerWindow(grazer.date.getTime());
		await SkyEvents.planIfAbsent({
			type: SKY_EVENT_TYPES.GRAZER,
			externalId: `${grazer.designation}@${dayKey(grazer.date)}`,
			startDate: window.start,
			endDate: window.end,
			payload: { asteroid: toSkyAsteroid(grazer) },
			source: fetched.source
		});
	}
}

/**
 * The full moons and eclipses of the coming days
 */
async function refreshAstronomy(now: Date): Promise<void> {
	const from = addDays(startOfDay(now), -1);
	const until = addDays(startOfDay(now), SkyConstants.CALENDAR_DAYS + 1);

	for (const peak of findFullMoons(from, until)) {
		const night = closestNight(peak);
		await SkyEvents.planIfAbsent({
			type: SKY_EVENT_TYPES.FULL_MOON,
			externalId: dayKey(night.day),
			startDate: night.start,
			endDate: night.end,
			payload: { peak: peak.getTime() },
			source: SKY_SOURCES.ASTRONOMY
		});
	}

	const halfWindow = hoursToMilliseconds(SkyConstants.ECLIPSE.HALF_WINDOW_HOURS);
	for (const eclipse of findEclipses(from, until)) {
		await SkyEvents.planIfAbsent({
			type: SKY_EVENT_TYPES.ECLIPSE,
			externalId: `${eclipse.body}-${dayKey(eclipse.peak)}`,
			startDate: new Date(eclipse.peak.getTime() - halfWindow),
			endDate: new Date(eclipse.peak.getTime() + halfWindow),
			payload: {
				body: eclipse.body,
				kind: eclipse.kind,
				peak: eclipse.peak.getTime()
			},
			source: SKY_SOURCES.ASTRONOMY
		});
	}
}

type FireballPlanning = {
	externalId: string;
	start: Date;
	impactEnergy: number;
	source: SkySource;
};

/**
 * Drop a fireball on a road of the main continent, the crater staying for a day
 */
async function planFireball(planning: FireballPlanning): Promise<void> {
	const road = pickFireballRoad(planning.externalId, MapLinkDataController.instance.getLinksOfMainContinent());
	await SkyEvents.planIfAbsent({
		type: SKY_EVENT_TYPES.FIREBALL,
		externalId: planning.externalId,
		startDate: planning.start,
		endDate: new Date(planning.start.getTime() + hoursToMilliseconds(SkyConstants.FIREBALL.ACTIVE_HOURS)),
		payload: {
			startMapId: road.startMap,
			endMapId: road.endMap,
			impactEnergy: planning.impactEnergy
		},
		source: planning.source
	});
}

/**
 * The fireballs known when the watch begins already fell: they are kept without ever being active
 */
async function recordPastFireball(record: FireballRecord): Promise<void> {
	await SkyEvents.planIfAbsent({
		type: SKY_EVENT_TYPES.FIREBALL,
		externalId: record.id,
		startDate: record.date,
		endDate: record.date,
		payload: {
			startMapId: 0, endMapId: 0, impactEnergy: record.impactEnergy
		},
		source: SKY_SOURCES.FIREBALL
	});
}

/**
 * When the watch of the fireballs began, starting it now if needed. It does not wait for NASA to answer: a service down
 * from the start is a drought too
 */
async function getFireballWatchStart(now: Date): Promise<Date> {
	const watchStart = await Settings.SKY_FIREBALL_WATCH_START.getValue();
	if (watchStart) {
		return new Date(watchStart);
	}
	await Settings.SKY_FIREBALL_WATCH_START.setValue(now.getTime());
	return now;
}

/**
 * A fireball falls in the game when it appears in the data of NASA. Those already known at the first answer are history
 */
async function readFireballs(now: Date): Promise<void> {
	let records: FireballRecord[];
	try {
		records = await fetchFireballs(new Date(now.getTime() - daysToMilliseconds(asDays(SkyConstants.FIREBALL.HISTORY_DAYS))));
	}
	catch {
		return;
	}

	if (!await Settings.SKY_FIREBALL_HISTORY_RECORDED.getValue()) {
		for (const record of records) {
			await recordPastFireball(record);
		}
		await Settings.SKY_FIREBALL_HISTORY_RECORDED.setValue(1);
		return;
	}

	for (const record of records) {
		await planFireball({
			externalId: record.id,
			start: now,
			impactEnergy: record.impactEnergy,
			source: SKY_SOURCES.FIREBALL
		});
	}
}

/**
 * After a month without any fireball, the game drops one of its own
 */
async function planFallbackFireball(watchStart: Date, now: Date): Promise<void> {
	const latest = await SkyEvents.getLatestStart(SKY_EVENT_TYPES.FIREBALL) ?? watchStart;
	if (now.getTime() - latest.getTime() < daysToMilliseconds(asDays(SkyConstants.FIREBALL.DROUGHT_DAYS))) {
		return;
	}
	const start = new Date(now.getTime() + RandomUtils.randInt(0, hoursToMilliseconds(SkyConstants.FIREBALL.FALLBACK_DELAY_HOURS)));
	await planFireball({
		externalId: `fallback-${start.getTime()}`,
		start,
		impactEnergy: SkyConstants.FIREBALL.FALLBACK_IMPACT_ENERGY,
		source: SKY_SOURCES.FALLBACK
	});
}

async function refreshFireballs(now: Date): Promise<void> {
	const watchStart = await getFireballWatchStart(now);
	await readFireballs(now);
	await planFallbackFireball(watchStart, now);
}

/**
 * The night following a measure above the threshold is an aurora night. A stronger measure widens its zone
 */
async function planAurora(measure: KpMeasure, source: SkySource, now: Date): Promise<void> {
	const band = auroraBandOfKp(measure.kp);
	const night = nextNightAfter(measure.date);
	if (!band || night.end <= now) {
		return;
	}
	const existing = await SkyEvents.getByExternalId(SKY_EVENT_TYPES.AURORA, dayKey(night.day));
	if (existing) {
		if (existing.getPayload<typeof SKY_EVENT_TYPES.AURORA>().kp < measure.kp) {
			existing.data = JSON.stringify({
				kp: measure.kp, band
			});
			await existing.save();
		}
		return;
	}
	await SkyEvents.planIfAbsent({
		type: SKY_EVENT_TYPES.AURORA,
		externalId: dayKey(night.day),
		startDate: night.start,
		endDate: night.end,
		payload: {
			kp: measure.kp, band
		},
		source
	});
}

async function refreshAuroras(now: Date): Promise<void> {
	const fetched = await fetchWithFallback(
		{
			fetch: fetchNoaaKp, source: SKY_SOURCES.NOAA
		},
		{
			fetch: () => fetchDonkiStorms(now), source: SKY_SOURCES.DONKI
		}
	);
	if (!fetched) {
		return;
	}
	for (const measure of fetched.data) {
		await planAurora(measure, fetched.source, now);
	}
}

/**
 * Whether a storm on its way is strong enough for an aurora, and close enough to be announced
 */
function isWorthAnnouncing(forecast: SolarStormForecast, now: Date, until: Date): boolean {
	const arrivesSoon = forecast.arrival >= now && forecast.arrival <= until;
	return arrivesSoon && forecast.kp >= SkyConstants.AURORA.MIN_KP;
}

/**
 * Announce the auroras the solar storms on their way may bring
 */
async function refreshAuroraForecasts(now: Date): Promise<void> {
	const forecasts = await fetchDonkiForecasts(now).catch(() => []);
	const until = addDays(now, SkyConstants.AURORA.FORECAST_DAYS);
	for (const forecast of forecasts.filter(candidate => isWorthAnnouncing(candidate, now, until))) {
		// A storm arriving by day lights the coming night
		const night = isNight(forecast.arrival) ? closestNight(forecast.arrival) : nextNightAfter(forecast.arrival);
		await SkyEvents.planIfAbsent({
			type: SKY_EVENT_TYPES.AURORA_FORECAST,
			externalId: dayKey(night.day),
			startDate: night.start,
			endDate: night.end,
			payload: { kp: forecast.kp },
			source: SKY_SOURCES.DONKI
		});
	}
}

/**
 * At its closest approach, a grazer makes the Echo Stones add their share to the blessing pool. A blessing running, or
 * already triggered today, delays it
 */
export async function feedPoolWithGrazers(now: Date): Promise<void> {
	const delay = hoursToMilliseconds(SkyConstants.GRAZER.POOL_CONTRIBUTION_DELAY_HOURS);
	const recent = await SkyEvents.getSince(SKY_EVENT_TYPES.GRAZER, new Date(now.getTime() - 2 * delay));
	for (const grazer of recent) {
		await feedPoolWithGrazer(grazer, now, delay);
	}
}

async function feedPoolWithGrazer(grazer: SkyEvent, now: Date, delay: number): Promise<void> {
	const { asteroid } = grazer.getPayload<typeof SKY_EVENT_TYPES.GRAZER>();
	const blessingManager = BlessingManager.getInstance();
	if (!isDueToFeedPool(grazer, now.getTime() - asteroid.closeApproach, delay) || !blessingManager.canSkyFeedPool()) {
		return;
	}

	// The claim and the pool commit together: a failure leaves the share to add at the next run
	try {
		await getModelSequelize(SkyEvent).transaction(async () => {
			// An offering may have filled the pool while the claim was being written, which undoes the claim
			if (await SkyEvents.claimContribution(grazer.id, now) && !await addShareToOpenPool(asteroid)) {
				throw new Error("The blessing pool closed while the grazer was feeding it");
			}
		});
	}
	catch (error) {
		await blessingManager.reload();
		throw error;
	}
}

/**
 * @returns false when the pool can not be fed anymore
 */
async function addShareToOpenPool(asteroid: SkyAsteroid): Promise<boolean> {
	const blessingManager = BlessingManager.getInstance();
	if (!blessingManager.canSkyFeedPool()) {
		return false;
	}

	// Nothing is awaited between the check and the change of the pool: no offering can slip in between
	await blessingManager.contributeFromSky(asteroid);
	return true;
}

/**
 * Whether a grazer passed recently enough and has not added its share yet
 */
function isDueToFeedPool(grazer: SkyEvent, sinceApproach: number, delay: number): boolean {
	const passedRecently = sinceApproach >= 0 && sinceApproach <= delay;
	return passedRecently && !grazer.contributedAt;
}

/**
 * Days of asteroids the calendar holds from today
 */
async function countDaysAhead(now: Date): Promise<number> {
	const latest = await SkyEvents.getLatestStart(SKY_EVENT_TYPES.DAY_OBJECT);
	if (!latest) {
		return 0;
	}
	return Math.max(0, Math.round((latest.getTime() - startOfDay(now).getTime()) / daysToMilliseconds(asDays(1))) + 1);
}

async function monitorCalendar(now: Date): Promise<void> {
	const daysAhead = await countDaysAhead(now);
	CrowniclesCoreMetrics.setSkyCalendarDaysAhead(daysAhead);
	if (daysAhead < SkyConstants.MIN_CALENDAR_DAYS_AHEAD) {
		CrowniclesLogger.error(`The sky calendar only holds ${daysAhead} days of asteroids ahead: the sources are failing`);
	}
}

type RefreshStep = {
	name: string;
	run: (now: Date) => Promise<void>;
	interval?: number;
};

const REFRESH_STEPS: readonly RefreshStep[] = [
	{
		name: "astronomy", run: refreshAstronomy
	},
	{
		name: "asteroids", run: refreshAsteroids
	},
	{
		name: "grazers", run: refreshGrazers, interval: SLOW_REFRESH_INTERVAL
	},
	{
		name: "fireballs", run: refreshFireballs
	},
	{
		name: "auroras", run: refreshAuroras
	},
	{
		name: "auroraForecasts", run: refreshAuroraForecasts, interval: SLOW_REFRESH_INTERVAL
	},
	{
		name: "grazerPool", run: feedPoolWithGrazers
	},
	{
		name: "monitoring", run: monitorCalendar
	}
];

export class SkyRefresh {
	private static running = false;

	private static lastRuns = new Map<string, number>();

	/**
	 * Fill the calendar and follow the live phenomena. A failing step never skips the others
	 */
	static async run(now: Date = new Date()): Promise<void> {
		if (SkyRefresh.running) {
			return;
		}
		SkyRefresh.running = true;
		try {
			for (const step of REFRESH_STEPS) {
				await SkyRefresh.runStep(step, now);
			}
		}
		finally {
			SkyRefresh.running = false;
		}
	}

	private static async runStep(step: RefreshStep, now: Date): Promise<void> {
		if (SkyRefresh.ranRecently(step, now)) {
			return;
		}
		SkyRefresh.lastRuns.set(step.name, now.getTime());
		try {
			await step.run(now);
		}
		catch (error) {
			CrowniclesLogger.errorWithObj(`Sky calendar step failed: ${step.name}`, error);
		}
	}

	/**
	 * Whether a step of a slow source ran too recently to run again
	 */
	private static ranRecently(step: RefreshStep, now: Date): boolean {
		const lastRun = SkyRefresh.lastRuns.get(step.name);
		if (!step.interval || lastRun === undefined) {
			return false;
		}
		return now.getTime() - lastRun < step.interval;
	}

	/**
	 * Forget the past runs, so that every step runs again
	 */
	static reset(): void {
		SkyRefresh.lastRuns.clear();
	}
}
