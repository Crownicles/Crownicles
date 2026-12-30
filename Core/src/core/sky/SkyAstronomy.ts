/*
 * The Moon and the eclipses, computed locally: the sky of the Moon is always known, whatever the external services do
 */
import {
	AstroTime, MoonPhase, NextGlobalSolarEclipse, NextLunarEclipse, SearchGlobalSolarEclipse, SearchLunarEclipse, SearchMoonPhase
} from "../utils/Astronomy";
import {
	ECLIPSE_BODIES, EclipseBody, EclipseKind, MOON_PHASES, MoonPhaseId
} from "../../../../Lib/src/constants/SkyConstants";

// External library connections, naming conventions can't be easily applied
/* eslint-disable new-cap */

const FULL_TURN_DEGREES = 360;

const FULL_MOON_DEGREES = 180;

const PHASE_DEGREES = FULL_TURN_DEGREES / MOON_PHASES.length;

/** More than a lunation, so a full moon is always found */
const FULL_MOON_SEARCH_DAYS = 40;

export function getMoonPhase(date: Date): MoonPhaseId {
	const index = Math.floor((MoonPhase(date) + PHASE_DEGREES / 2) / PHASE_DEGREES) % MOON_PHASES.length;
	return MOON_PHASES[index];
}

/**
 * Full moons between two dates
 */
export function findFullMoons(from: Date, until: Date): Date[] {
	const fullMoons: Date[] = [];
	let start = from;
	for (;;) {
		const found = SearchMoonPhase(FULL_MOON_DEGREES, start, FULL_MOON_SEARCH_DAYS);
		if (!found || found.date >= until) {
			return fullMoons;
		}
		fullMoons.push(found.date);
		start = found.AddDays(1).date;
	}
}

export type Eclipse = {
	body: EclipseBody;
	kind: EclipseKind;
	peak: Date;
};

type EclipseInfo = {
	kind: string;
	peak: AstroTime;
};

function collectEclipses(body: EclipseBody, first: EclipseInfo, next: (peak: AstroTime) => EclipseInfo, until: Date): Eclipse[] {
	const eclipses: Eclipse[] = [];
	for (let eclipse = first; eclipse.peak.date < until; eclipse = next(eclipse.peak)) {
		eclipses.push({
			body,
			kind: eclipse.kind as EclipseKind,
			peak: eclipse.peak.date
		});
	}
	return eclipses;
}

/**
 * Eclipses of the Moon and of the Sun whose peak is between two dates
 */
export function findEclipses(from: Date, until: Date): Eclipse[] {
	const lunar = SearchLunarEclipse(from);
	const solar = SearchGlobalSolarEclipse(new AstroTime(from));
	return [...collectEclipses(ECLIPSE_BODIES.MOON, lunar, NextLunarEclipse, until), ...collectEclipses(ECLIPSE_BODIES.SUN, solar, NextGlobalSolarEclipse, until)]
		.sort((a, b) => a.peak.getTime() - b.peak.getTime());
}
