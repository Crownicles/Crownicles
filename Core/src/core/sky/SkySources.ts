/*
 * Requests to the sky services. Each one can fail: the caller decides of the fallback
 */
import { callSkyApi } from "./SkyApi";
import {
	CloseApproach, FireballRecord, KpMeasure, parseCloseApproaches, parseDonkiForecasts, parseDonkiStorms, parseFireballs,
	parseNeoWsFeed, parseNoaaKp, SolarStormForecast
} from "./SkyParsers";
import { EXTERNAL_APIS } from "../bot/CrowniclesCoreMetrics";
import { botConfig } from "../../bootstrap";
import { SkyConstants } from "../../../../Lib/src/constants/SkyConstants";
import { addDays } from "./SkyNights";

const NEO_WS_FEED_URL = "https://www.neowsapp.com/rest/v1/feed";

const CAD_URL = "https://ssd-api.jpl.nasa.gov/cad.api";

const FIREBALL_URL = "https://ssd-api.jpl.nasa.gov/fireball.api";

const NOAA_KP_URL = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json";

const DONKI_URL = "https://api.nasa.gov/DONKI";

/** NeoWs gives at most 7 days after the first one in one request */
const NEO_WS_MAX_SPAN_DAYS = 7;

/** Search radius of the CAD fallback of the daily asteroids, in astronomical units */
const CAD_DAILY_MAX_DISTANCE_AU = "0.2";

/** DONKI lists the storms and simulations of the last days */
const DONKI_LOOKBACK_DAYS = 5;

/**
 * UTC date of an API request
 */
function apiDate(date: Date): string {
	return date.toISOString().slice(0, 10);
}

export function fetchNeoWsApproaches(from: Date): Promise<CloseApproach[]> {
	const url = `${NEO_WS_FEED_URL}?start_date=${apiDate(from)}&end_date=${apiDate(addDays(from, NEO_WS_MAX_SPAN_DAYS))}`;
	return callSkyApi(EXTERNAL_APIS.NEO_WS, url, parseNeoWsFeed);
}

function fetchCad(query: string, hazardous: boolean): Promise<CloseApproach[]> {
	return callSkyApi(EXTERNAL_APIS.CAD, `${CAD_URL}?${query}`, answer => parseCloseApproaches(answer, hazardous));
}

/**
 * Approaches from the CAD API with the hazardous ones flagged, asked apart since CAD does not flag them. JPL takes one
 * request at a time
 */
async function fetchFlaggedCad(query: string): Promise<CloseApproach[]> {
	const approaches = await fetchCad(query, false);
	const hazardous = await fetchCad(`${query}&pha=true`, true);
	const hazardousDesignations = new Set(hazardous.map(approach => approach.designation));
	return approaches.map(approach => ({
		...approach,
		hazardous: hazardousDesignations.has(approach.designation)
	}));
}

/**
 * Daily asteroids from the CAD API
 */
export function fetchCadDailyApproaches(from: Date): Promise<CloseApproach[]> {
	return fetchFlaggedCad(`date-min=${apiDate(from)}&date-max=${apiDate(addDays(from, SkyConstants.CALENDAR_DAYS + 1))}&dist-max=${CAD_DAILY_MAX_DISTANCE_AU}`);
}

/**
 * Passes closer than the Moon from the CAD API, known at least the given days ahead
 */
export function fetchCadGrazers(now: Date): Promise<CloseApproach[]> {
	const from = addDays(now, SkyConstants.GRAZER.MIN_NOTICE_DAYS);
	const until = addDays(now, SkyConstants.CALENDAR_DAYS + 1);
	return fetchFlaggedCad(`date-min=${apiDate(from)}&date-max=${apiDate(until)}&dist-max=${SkyConstants.GRAZER.MAX_DISTANCE_LUNAR}LD`);
}

export function fetchFireballs(since: Date): Promise<FireballRecord[]> {
	return callSkyApi(EXTERNAL_APIS.FIREBALL, `${FIREBALL_URL}?date-min=${apiDate(since)}`, parseFireballs);
}

export function fetchNoaaKp(): Promise<KpMeasure[]> {
	return callSkyApi(EXTERNAL_APIS.NOAA_KP, NOAA_KP_URL, parseNoaaKp);
}

function donkiUrl(service: string, now: Date): string {
	return `${DONKI_URL}/${service}?startDate=${apiDate(addDays(now, -DONKI_LOOKBACK_DAYS))}&endDate=${apiDate(now)}&api_key=${encodeURIComponent(botConfig.NASA_API_KEY)}`;
}

export function fetchDonkiStorms(now: Date): Promise<KpMeasure[]> {
	return callSkyApi(EXTERNAL_APIS.DONKI, donkiUrl("GST", now), parseDonkiStorms);
}

export function fetchDonkiForecasts(now: Date): Promise<SolarStormForecast[]> {
	return callSkyApi(EXTERNAL_APIS.DONKI, donkiUrl("WSAEnlilSimulations", now), parseDonkiForecasts);
}
