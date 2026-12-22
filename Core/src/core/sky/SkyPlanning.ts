/*
 * Which events the sky calendar holds, from the data of the sky. These functions are pure: the background task reads the
 * sources and writes the calendar
 */
import { CloseApproach } from "./SkyParsers";
import {
	asteroidName, hashText
} from "./AsteroidNames";
import {
	dayKey, GameNight
} from "./SkyNights";
import {
	AURORA_BANDS, AuroraBand, LitAuroraBand, SkyConstants
} from "../../../../Lib/src/constants/SkyConstants";
import { SkyAsteroid } from "../../../../Lib/src/types/SkyEvent";
import {
	daysToMilliseconds, hoursToMilliseconds, minutesToMilliseconds
} from "../../../../Lib/src/utils/TimeUtils";
import {
	asDays, asMinutes
} from "../../../../Lib/src/types/TimeTypes";

/**
 * Distances are told with one decimal, two under one lunar distance
 */
function roundDistance(distanceLunar: number): number {
	const factor = distanceLunar < 1 ? 100 : 10;
	return Math.round(distanceLunar * factor) / factor;
}

export function toSkyAsteroid(approach: CloseApproach): SkyAsteroid {
	return {
		name: asteroidName(approach.designation),
		distanceLunar: roundDistance(approach.distanceLunar),
		diameterMeters: Math.round(approach.diameterMeters),
		hazardous: approach.hazardous,
		closeApproach: approach.date.getTime()
	};
}

/**
 * The asteroid passing closest on the given day
 */
export function pickDayObject(approaches: CloseApproach[], day: Date): CloseApproach | undefined {
	const key = dayKey(day);
	return approaches.filter(approach => dayKey(approach.date) === key)
		.sort((a, b) => a.distanceLunar - b.distanceLunar)[0];
}

/**
 * Asteroids observable during a night: the hazardous ones first, then the closest ones, with windows which do not overlap.
 * Grazers are planned apart
 */
export function pickRendezvous(approaches: CloseApproach[], night: GameNight): CloseApproach[] {
	const windowGap = minutesToMilliseconds(asMinutes(2 * SkyConstants.RENDEZVOUS.HALF_WINDOW_MINUTES));
	const candidates = approaches
		.filter(approach => approach.date >= night.start && approach.date < night.end && approach.distanceLunar >= SkyConstants.GRAZER.MAX_DISTANCE_LUNAR)
		.sort((a, b) => Number(b.hazardous) - Number(a.hazardous) || a.distanceLunar - b.distanceLunar);

	const picked: CloseApproach[] = [];
	for (const candidate of candidates) {
		if (picked.length >= SkyConstants.RENDEZVOUS.MAX_PER_NIGHT) {
			break;
		}
		if (picked.every(other => other.designation !== candidate.designation && Math.abs(other.date.getTime() - candidate.date.getTime()) >= windowGap)) {
			picked.push(candidate);
		}
	}
	return picked.sort((a, b) => a.date.getTime() - b.date.getTime());
}

/**
 * Whether no window of 30 days holds too many grazers
 */
function respectsRollingLimit(times: number[]): boolean {
	const window = daysToMilliseconds(asDays(SkyConstants.GRAZER.ROLLING_DAYS));
	return times.every(end => times.filter(time => time > end - window && time <= end).length <= SkyConstants.GRAZER.MAX_PER_ROLLING_DAYS);
}

/**
 * Whether a grazer can pass at the given time: a few days away from the others, and not one too many in a month
 */
function hasRoomAt(time: number, others: number[]): boolean {
	const minGap = daysToMilliseconds(asDays(SkyConstants.GRAZER.MIN_GAP_DAYS));
	return others.every(other => Math.abs(other - time) >= minGap) && respectsRollingLimit([...others, time]);
}

/**
 * Grazers to add to the calendar: closer than the Moon, known long enough ahead, at least a few days apart and never
 * too many in a month. An announced grazer stays, even if a closer one is discovered later
 * @param plannedTimes - Closest approaches of the grazers already planned
 * @param plannedDesignations - Asteroids of the grazers already planned
 */
export function pickGrazers(
	approaches: CloseApproach[],
	planned: {
		times: number[]; designations: string[];
	},
	now: Date
): CloseApproach[] {
	const earliest = now.getTime() + daysToMilliseconds(asDays(SkyConstants.GRAZER.MIN_NOTICE_DAYS));
	const times = [...planned.times];
	const designations = new Set(planned.designations);
	const picked: CloseApproach[] = [];

	const candidates = approaches
		.filter(approach => approach.distanceLunar < SkyConstants.GRAZER.MAX_DISTANCE_LUNAR && approach.date.getTime() >= earliest)
		.sort((a, b) => a.date.getTime() - b.date.getTime());
	for (const candidate of candidates) {
		const time = candidate.date.getTime();
		if (designations.has(candidate.designation) || !hasRoomAt(time, times)) {
			continue;
		}
		times.push(time);
		designations.add(candidate.designation);
		picked.push(candidate);
	}
	return picked;
}

/**
 * Share of the blessing pool a grazer adds: the closer it passes, the more
 */
export function grazerPoolShare(distanceLunar: number): number {
	const {
		MIN, MAX
	} = SkyConstants.GRAZER.POOL_SHARE;
	const closeness = 1 - Math.min(1, Math.max(0, distanceLunar / SkyConstants.GRAZER.MAX_DISTANCE_LUNAR));
	return MIN + (MAX - MIN) * closeness;
}

export function grazerWindow(closeApproach: number): {
	start: Date; end: Date;
} {
	const half = hoursToMilliseconds(SkyConstants.GRAZER.VIBRATION_HALF_HOURS);
	return {
		start: new Date(closeApproach - half),
		end: new Date(closeApproach + half)
	};
}

/**
 * The road a fireball falls on, always the same for the same fireball
 */
export function pickFireballRoad<Link>(fireballKey: string, links: Link[]): Link {
	return links[hashText(fireballKey) % links.length];
}

export function craterLoot(impactEnergy: number): {
	meteoricIron: number; rareMaterials: number;
} {
	const tiers = SkyConstants.FIREBALL.LOOT_TIERS;
	return tiers.find(tier => impactEnergy < tier.maxImpactEnergy) ?? tiers[tiers.length - 1];
}

/**
 * Widest zone an aurora of the given K index is seen in, null below the index of an aurora
 */
export function auroraBandOfKp(kp: number): LitAuroraBand | null {
	if (kp >= SkyConstants.AURORA.CONTINENT_KP) {
		return AURORA_BANDS.CONTINENT;
	}
	if (kp >= SkyConstants.AURORA.CELESTRUM_KP) {
		return AURORA_BANDS.CELESTRUM;
	}
	return kp >= SkyConstants.AURORA.MIN_KP ? AURORA_BANDS.NORTH : null;
}

const BAND_REACH: Record<AuroraBand, number> = {
	[AURORA_BANDS.NORTH]: 1,
	[AURORA_BANDS.CELESTRUM]: 2,
	[AURORA_BANDS.CONTINENT]: 3,
	[AURORA_BANDS.NONE]: Number.POSITIVE_INFINITY
};

/**
 * Whether an aurora reaching the given band is seen at a place of the given latitude band
 */
export function isBandLit(placeBand: AuroraBand, auroraBand: LitAuroraBand): boolean {
	return BAND_REACH[placeBand] <= BAND_REACH[auroraBand];
}
