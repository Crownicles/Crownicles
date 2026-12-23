import {
	EclipseBody, EclipseKind, LitAuroraBand, SKY_EVENT_TYPES, SkyEventType
} from "../constants/SkyConstants";
import { MaterialQuantity } from "./MaterialQuantity";
import { Badge } from "./Badge";

/**
 * An asteroid passing close to the Earth, with its name in the game world
 */
export type SkyAsteroid = {

	/** Name given by the game, always the same for a given asteroid */
	name: string;

	/** Closest distance to the Earth, the distance of the Moon being 1 */
	distanceLunar: number;

	diameterMeters: number;

	/** Whether NASA holds it as potentially hazardous */
	hazardous: boolean;

	/** Time of the closest approach, in milliseconds */
	closeApproach: number;
};

export type SkyRoad = {
	startMapId: number;

	endMapId: number;
};

/**
 * A fireball and the road it fell on
 */
export type SkyFireball = SkyRoad & {

	/** Energy of the impact, in kilotons of TNT */
	impactEnergy: number;
};

/**
 * Data of each kind of sky event
 */
export type SkyEventPayloads = {
	[SKY_EVENT_TYPES.DAY_OBJECT]: { asteroid: SkyAsteroid };
	[SKY_EVENT_TYPES.RENDEZVOUS]: { asteroid: SkyAsteroid };
	[SKY_EVENT_TYPES.GRAZER]: { asteroid: SkyAsteroid };
	[SKY_EVENT_TYPES.FIREBALL]: SkyFireball;
	[SKY_EVENT_TYPES.FULL_MOON]: { peak: number };
	[SKY_EVENT_TYPES.ECLIPSE]: {
		body: EclipseBody;
		kind: EclipseKind;
		peak: number;
	};
	[SKY_EVENT_TYPES.AURORA]: {
		kp: number;
		band: LitAuroraBand;
	};
	[SKY_EVENT_TYPES.AURORA_FORECAST]: { kp: number };
};

export type SkyEventDetails = {
	[Type in SkyEventType]: { type: Type } & SkyEventPayloads[Type]
}[SkyEventType];

/**
 * An event of the sky calendar, as told to a player
 */
export type SkyEventView = {
	startDate: number;

	endDate: number;

	details: SkyEventDetails;
};

/**
 * What a player earns by observing the sky, or by completing steps of the sky notebook
 */
export type SkyReward = {
	money: number;

	experience: number;

	badge?: Badge;
};

/**
 * What the crater of a fireball holds
 */
export type SkyCraterLoot = MaterialQuantity[];
