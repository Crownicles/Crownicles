/*
 * Turn the answers of the sky APIs into the data of the game. Every parser throws on an answer it does not understand,
 * rather than planning events out of half-read data
 */

/**
 * A close approach of an asteroid, as read from NeoWs or the CAD API of JPL
 */
export type CloseApproach = {

	/** Designation of the asteroid, the same in both APIs */
	designation: string;

	distanceLunar: number;

	diameterMeters: number;

	hazardous: boolean;

	date: Date;
};

export type FireballRecord = {

	/** Identifies the fireball */
	id: string;

	date: Date;

	/** Total radiated energy, in units of 10¹⁰ joules */
	radiatedEnergy: number;

	/** Estimated impact energy, in kilotons */
	impactEnergy: number;
};

export type KpMeasure = {
	date: Date;
	kp: number;
};

export type SolarStormForecast = {
	arrival: Date;
	kp: number;
};

/** Distance of the Moon in astronomical units, the unit of the CAD API */
const LUNAR_DISTANCE_AU = 0.0025695553;

/** Mean albedo used by NASA to estimate a diameter from the absolute magnitude */
const ALBEDO = 0.14;

/** Diameter in kilometers of a body of albedo 1 and magnitude 0 */
const MAGNITUDE_DIAMETER_FACTOR = 1329;

const METERS_PER_KILOMETER = 1000;

const CAD_DATE = /^(\d{4})-([A-Za-z]{3})-(\d{2}) (\d{2}):(\d{2})$/;

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
];

function toNumber(value: unknown): number {
	const number = typeof value === "string" && value.trim() === "" ? Number.NaN : Number(value);
	if (value === null || !Number.isFinite(number)) {
		throw new Error(`Not a number: ${String(value)}`);
	}
	return number;
}

function toDate(value: unknown): Date {
	const date = new Date(typeof value === "number" ? value : String(value));
	if (Number.isNaN(date.getTime())) {
		throw new Error(`Not a date: ${String(value)}`);
	}
	return date;
}

/**
 * Date of an UTC time written without time zone
 */
function toUtcDate(value: string): Date {
	return toDate(`${value.replace(" ", "T").replace(/Z$/, "")}Z`);
}

function toArray(value: unknown): unknown[] {
	if (!Array.isArray(value)) {
		throw new Error("Not a list");
	}
	return value;
}

/**
 * Designation of an asteroid from its NeoWs name: its number when it has one, else its provisional designation
 */
export function designationOfName(name: string): string {
	const numbered = (/^(\d+)\s/).exec(name);
	if (numbered) {
		return numbered[1];
	}
	const provisional = (/\(([^)]+)\)/).exec(name);
	return (provisional ? provisional[1] : name).trim();
}

type NeoWsApproach = {
	orbiting_body: string;
	epoch_date_close_approach: number;
	miss_distance: { lunar: string };
};

type NeoWsObject = {
	name: string;
	is_potentially_hazardous_asteroid: boolean;
	estimated_diameter: {
		meters: {
			estimated_diameter_min: number; estimated_diameter_max: number;
		};
	};
	close_approach_data: NeoWsApproach[];
};

function parseNeoWsObject(object: NeoWsObject): CloseApproach[] {
	const diameter = object.estimated_diameter.meters;
	return object.close_approach_data
		.filter(approach => approach.orbiting_body === "Earth")
		.map(approach => ({
			designation: designationOfName(object.name),
			distanceLunar: toNumber(approach.miss_distance.lunar),
			diameterMeters: (toNumber(diameter.estimated_diameter_min) + toNumber(diameter.estimated_diameter_max)) / 2,
			hazardous: Boolean(object.is_potentially_hazardous_asteroid),
			date: toDate(toNumber(approach.epoch_date_close_approach))
		}));
}

/**
 * Close approaches of a NeoWs feed
 */
export function parseNeoWsFeed(answer: unknown): CloseApproach[] {
	const days = (answer as { near_earth_objects: Record<string, NeoWsObject[]> }).near_earth_objects;
	if (!days || typeof days !== "object") {
		throw new Error("No near_earth_objects");
	}
	return Object.values(days).flatMap(objects => toArray(objects).flatMap(object => parseNeoWsObject(object as NeoWsObject)));
}

/**
 * Rows of a JPL answer, each one read through the names of its fields. An answer without any result has no field at all
 */
function parseJplRows(answer: unknown): Record<string, unknown>[] {
	const {
		count, fields, data
	} = answer as {
		count: unknown; fields?: string[]; data?: unknown[][];
	};
	if (toNumber(count) === 0) {
		return [];
	}
	const names = toArray(fields) as string[];
	return toArray(data).map(row => Object.fromEntries(names.map((name, index) => [name, (row as unknown[])[index]])));
}

function parseCadDate(value: string): Date {
	const match = CAD_DATE.exec(value);
	const month = match ? MONTHS.indexOf(match[2]) : -1;
	if (!match || month < 0) {
		throw new Error(`Unexpected CAD date ${value}`);
	}
	return new Date(Date.UTC(Number(match[1]), month, Number(match[3]), Number(match[4]), Number(match[5])));
}

function estimateDiameterMeters(magnitude: number): number {
	return MAGNITUDE_DIAMETER_FACTOR / Math.sqrt(ALBEDO) * 10 ** (-magnitude / 5) * METERS_PER_KILOMETER;
}

/**
 * Close approaches of the CAD API
 * @param hazardous - Whether the request only asked for potentially hazardous asteroids
 */
export function parseCloseApproaches(answer: unknown, hazardous = false): CloseApproach[] {
	return parseJplRows(answer).map(row => ({
		designation: String(row.des).trim(),
		distanceLunar: toNumber(row.dist) / LUNAR_DISTANCE_AU,
		diameterMeters: estimateDiameterMeters(toNumber(row.h)),
		hazardous,
		date: parseCadDate(String(row.cd))
	}));
}

export function parseFireballs(answer: unknown): FireballRecord[] {
	return parseJplRows(answer).map(row => ({
		id: String(row.date),
		date: toUtcDate(String(row.date)),
		radiatedEnergy: toNumber(row.energy),
		impactEnergy: toNumber(row["impact-e"])
	}));
}

/**
 * Planetary K index measured by NOAA
 */
export function parseNoaaKp(answer: unknown): KpMeasure[] {
	return toArray(answer).map(measure => {
		const {
			time_tag: timeTag, Kp: kp
		} = measure as {
			time_tag: string; Kp: number;
		};
		return {
			date: toUtcDate(String(timeTag)),
			kp: toNumber(kp)
		};
	});
}

/**
 * K indexes of the geomagnetic storms listed by DONKI
 */
export function parseDonkiStorms(answer: unknown): KpMeasure[] {
	return toArray(answer).flatMap(storm => toArray((storm as { allKpIndex: unknown }).allKpIndex).map(measure => {
		const {
			observedTime, kpIndex
		} = measure as {
			observedTime: string; kpIndex: number;
		};
		return {
			date: toDate(observedTime),
			kp: toNumber(kpIndex)
		};
	}));
}

type DonkiSimulation = {
	estimatedShockArrivalTime: string | null;
	kp_18: number | null;
	kp_90: number | null;
	kp_135: number | null;
	kp_180: number | null;
};

/**
 * Arrivals of solar storms on the Earth predicted by DONKI, with the strongest K index they may reach
 */
export function parseDonkiForecasts(answer: unknown): SolarStormForecast[] {
	return (toArray(answer) as DonkiSimulation[]).flatMap(simulation => {
		const indexes = [
			simulation.kp_18,
			simulation.kp_90,
			simulation.kp_135,
			simulation.kp_180
		].filter(index => index !== null && index !== undefined);
		if (!simulation.estimatedShockArrivalTime || indexes.length === 0) {
			return [];
		}
		return [
			{
				arrival: toDate(simulation.estimatedShockArrivalTime),
				kp: Math.max(...indexes.map(toNumber))
			}
		];
	});
}
