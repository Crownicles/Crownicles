import { Badge } from "./Badge";
import { PetBasicInfo } from "./PetExpedition";

export const SKY_EVENT_TYPES = {
	DAY_OBJECT: "dayObject",
	RENDEZVOUS: "rendezvous",
	GRAZER: "grazer",
	FIREBALL: "fireball",
	FULL_MOON: "fullMoon",
	ECLIPSE: "eclipse",
	AURORA: "aurora",
	AURORA_FORECAST: "auroraForecast"
} as const;
export type SkyEventType = typeof SKY_EVENT_TYPES[keyof typeof SKY_EVENT_TYPES];

export const ECLIPSE_BODIES = {
	SUN: "sun", MOON: "moon"
} as const;
export type EclipseBody = typeof ECLIPSE_BODIES[keyof typeof ECLIPSE_BODIES];

export const ECLIPSE_KINDS = {
	PENUMBRAL: "penumbral", PARTIAL: "partial", ANNULAR: "annular", TOTAL: "total"
} as const;
export type EclipseKind = typeof ECLIPSE_KINDS[keyof typeof ECLIPSE_KINDS];

export const LIT_AURORA_BANDS = [
	"north",
	"celestrum",
	"continent"
] as const;
export type LitAuroraBand = typeof LIT_AURORA_BANDS[number];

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

export const ASTEROID_SIZE_IDS = [
	"cart",
	"house",
	"tower",
	"village",
	"city",
	"mountain"
] as const;
export type AsteroidSizeId = typeof ASTEROID_SIZE_IDS[number];

export type SkyAsteroid = {
	name: string;

	/** Closest distance to the Earth, the distance of the Moon being 1. */
	distanceLunar: number;

	/** What its diameter compares to in the game world, told by the server. */
	size: AsteroidSizeId;
	hazardous: boolean;
	closeApproach: number;
};

export type SkyEventDetails =
	| {
		type: typeof SKY_EVENT_TYPES.DAY_OBJECT | typeof SKY_EVENT_TYPES.RENDEZVOUS | typeof SKY_EVENT_TYPES.GRAZER; asteroid: SkyAsteroid;
	}
	| {
		type: typeof SKY_EVENT_TYPES.FIREBALL; startMapId: number; endMapId: number;
	}
	| { type: typeof SKY_EVENT_TYPES.FULL_MOON | typeof SKY_EVENT_TYPES.AURORA_FORECAST }
	| {
		type: typeof SKY_EVENT_TYPES.ECLIPSE; body: EclipseBody; kind: EclipseKind; peak: number;
	}
	| {
		type: typeof SKY_EVENT_TYPES.AURORA; band: LitAuroraBand;
	};

export type SkyEventView = {
	startDate: number;
	endDate: number;
	details: SkyEventDetails;
};

export type SkyReward = {
	money: number;
	experience: number;
	badge?: Badge;
};

export type SkyObservation = {
	event: SkyEventView;
	reward: SkyReward;

	/** Reward of the steps of the sky notebook this observation completed. */
	questReward?: SkyReward;

	/** What an aurora did to the pet watching it with its master. */
	auroraPet?: {
		pet: PetBasicInfo; becameIridescent: boolean; away?: boolean;
	};
};
