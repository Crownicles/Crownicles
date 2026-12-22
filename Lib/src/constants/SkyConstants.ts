import { asHours } from "../types/TimeTypes";

/**
 * Kinds of events of the sky calendar
 */
export const SKY_EVENT_TYPES = {
	/** The asteroid passing closest to the Earth on a given day, the one the astronomer speaks about */
	DAY_OBJECT: "dayObject",

	/** An asteroid passing during the game night, observable with the telescope */
	RENDEZVOUS: "rendezvous",

	/** A small asteroid passing closer than the Moon, which makes the Echo Stones vibrate */
	GRAZER: "grazer",

	/** A fireball which fell on a road */
	FIREBALL: "fireball",

	FULL_MOON: "fullMoon",

	ECLIPSE: "eclipse",

	/** A night during which the sky lights up over a part of the continent */
	AURORA: "aurora",

	/** A solar storm announced a few days ahead: an aurora may follow */
	AURORA_FORECAST: "auroraForecast"
} as const;

export type SkyEventType = typeof SKY_EVENT_TYPES[keyof typeof SKY_EVENT_TYPES];

/**
 * Where the data of a sky event come from
 */
export const SKY_SOURCES = {
	NEO_WS: "neows",
	CAD: "cad",
	FIREBALL: "fireball",
	NOAA: "noaa",
	DONKI: "donki",
	ASTRONOMY: "astronomy",
	FALLBACK: "fallback"
} as const;

export type SkySource = typeof SKY_SOURCES[keyof typeof SKY_SOURCES];

/**
 * Events the telescope shows, the first one of the list being observed first when several are running
 */
export const OBSERVABLE_SKY_EVENT_TYPES = [
	SKY_EVENT_TYPES.AURORA,
	SKY_EVENT_TYPES.ECLIPSE,
	SKY_EVENT_TYPES.GRAZER,
	SKY_EVENT_TYPES.RENDEZVOUS,
	SKY_EVENT_TYPES.FULL_MOON
] as const;

export type ObservableSkyEventType = typeof OBSERVABLE_SKY_EVENT_TYPES[number];

/**
 * Latitude band of a map location: the stronger the geomagnetic storm, the further the aurora is seen.
 * Each band sees the auroras of its own level and of the stronger ones
 */
export const AURORA_BANDS = {
	NORTH: "north",
	CELESTRUM: "celestrum",
	CONTINENT: "continent",

	/** Places where no aurora is ever seen */
	NONE: "none"
} as const;

export type AuroraBand = typeof AURORA_BANDS[keyof typeof AURORA_BANDS];

export type LitAuroraBand = Exclude<AuroraBand, typeof AURORA_BANDS.NONE>;

export const ECLIPSE_BODIES = {
	SUN: "sun",
	MOON: "moon"
} as const;

export type EclipseBody = typeof ECLIPSE_BODIES[keyof typeof ECLIPSE_BODIES];

export const ECLIPSE_KINDS = {
	PENUMBRAL: "penumbral",
	PARTIAL: "partial",
	ANNULAR: "annular",
	TOTAL: "total"
} as const;

export type EclipseKind = typeof ECLIPSE_KINDS[keyof typeof ECLIPSE_KINDS];

/**
 * The eight phases of the Moon, in their order from the new moon
 */
export const MOON_PHASES = [
	"newMoon",
	"waxingCrescent",
	"firstQuarter",
	"waxingGibbous",
	"fullMoon",
	"waningGibbous",
	"lastQuarter",
	"waningCrescent"
] as const;

export type MoonPhaseId = typeof MOON_PHASES[number];

/**
 * Sizes of an asteroid, compared to things of the game world, from the smallest
 */
export const ASTEROID_SIZES = [
	{
		id: "cart", maxDiameterMeters: 5
	},
	{
		id: "house", maxDiameterMeters: 20
	},
	{
		id: "tower", maxDiameterMeters: 60
	},
	{
		id: "village", maxDiameterMeters: 250
	},
	{
		id: "city", maxDiameterMeters: 1000
	},
	{
		id: "mountain", maxDiameterMeters: Number.POSITIVE_INFINITY
	}
] as const;

export type AsteroidSizeId = typeof ASTEROID_SIZES[number]["id"];

export abstract class SkyConstants {
	/** Days of the calendar filled ahead */
	static readonly CALENDAR_DAYS = 7;

	/** The coverage of the calendar below which something is wrong with the sources */
	static readonly MIN_CALENDAR_DAYS_AHEAD = 2;

	/** Sources announcing phenomena days ahead are asked again this often */
	static readonly SLOW_REFRESH_HOURS = asHours(3);

	/** How far the astronomer tells the agenda of the sky */
	static readonly AGENDA_HOURS = asHours(48);

	/** Entries of the agenda the astronomer tells at most */
	static readonly AGENDA_MAX_ENTRIES = 5;

	static readonly RENDEZVOUS = {
		MAX_PER_NIGHT: 2,

		/** The observation window opens this many minutes before the closest approach and closes as many after */
		HALF_WINDOW_MINUTES: 45
	};

	static readonly GRAZER = {
		MAX_DISTANCE_LUNAR: 1,

		/** The astronomer only announces a grazer known at least this long before */
		MIN_NOTICE_DAYS: 2,

		ROLLING_DAYS: 30,

		MAX_PER_ROLLING_DAYS: 3,

		MIN_GAP_DAYS: 5,

		/** The Echo Stones vibrate from this many hours before the closest approach until as many after */
		VIBRATION_HALF_HOURS: asHours(3),

		/** While the Echo Stones vibrate, an offering at the altar weighs this many times in the pool */
		OFFERING_MULTIPLIER: 2,

		/**
		 * Share of the blessing pool the grazer adds by itself at its closest approach:
		 * the minimum at the distance of the Moon, the maximum for a grazer brushing the Earth
		 */
		POOL_SHARE: {
			MIN: 0.15,
			MAX: 0.4
		},

		/** After the closest approach, the grazer still feeds the pool for this long, a running blessing delaying it */
		POOL_CONTRIBUTION_DELAY_HOURS: asHours(24)
	};

	static readonly FIREBALL = {
		ACTIVE_HOURS: asHours(24),

		/** Without any real fireball for this long, the game drops one of its own */
		DROUGHT_DAYS: 30,

		/** Fireballs older than this are never read again: long enough to know the last one, even after a long dry spell */
		HISTORY_DAYS: 180,

		/** A fallback fireball falls at a random moment within these hours */
		FALLBACK_DELAY_HOURS: asHours(24),

		/** Impact energy in kilotons given to a fallback fireball */
		FALLBACK_IMPACT_ENERGY: 0.1,

		/** Loot of the crater, by impact energy in kilotons: the first tier whose limit the energy is under */
		LOOT_TIERS: [
			{
				maxImpactEnergy: 0.2, meteoricIron: 1, rareMaterials: 1
			},
			{
				maxImpactEnergy: 1, meteoricIron: 2, rareMaterials: 1
			},
			{
				maxImpactEnergy: 5, meteoricIron: 3, rareMaterials: 2
			},
			{
				maxImpactEnergy: Number.POSITIVE_INFINITY, meteoricIron: 4, rareMaterials: 3
			}
		],

		/** The new material only found in craters */
		METEORIC_IRON_MATERIAL_ID: 91
	};

	static readonly AURORA = {
		/** Kp index from which the night is an aurora night, for the north only */
		MIN_KP: 5,

		CELESTRUM_KP: 7,

		CONTINENT_KP: 8,

		/** Solar storms announced further than this are ignored */
		FORECAST_DAYS: 3,

		/** Chance for the pet watching the aurora to keep its colors */
		IRIDESCENCE_CHANCE: {
			DEFAULT: 0.2,

			/** The pet is trained: it is attached to its master */
			ATTACHED: 0.4
		},

		/** During an aurora night, in the lit zone, a pet is found this many times more often */
		FIND_PET_WEIGHT_MULTIPLIER: 4
	};

	static readonly ECLIPSE = {
		HALF_WINDOW_HOURS: asHours(2)
	};

	/** Points of expedition failure risk an iridescent pet avoids, on the scale of the locations it likes */
	static readonly IRIDESCENT_RISK_REDUCTION = 5;

	/** Reward of an observation with the telescope, or of a crater, for each kind of event */
	static readonly OBSERVATION_REWARDS = {
		[SKY_EVENT_TYPES.RENDEZVOUS]: {
			money: 60, experience: 40
		},
		[SKY_EVENT_TYPES.GRAZER]: {
			money: 200, experience: 150
		},
		[SKY_EVENT_TYPES.FULL_MOON]: {
			money: 80, experience: 60
		},
		[SKY_EVENT_TYPES.ECLIPSE]: {
			money: 300, experience: 250
		},
		[SKY_EVENT_TYPES.AURORA]: {
			money: 100, experience: 80
		}
	} as const;

	/** A potentially hazardous asteroid multiplies the reward of its observation */
	static readonly HAZARDOUS_REWARD_MULTIPLIER = 2;

	/** The astronomer is remembered this long: the telescope tells the next rendezvous meanwhile */
	static readonly ASTRONOMER_MEMORY_HOURS = asHours(48);
}
