import { Effect } from "../types/Effect";

/**
 * How long the result of a fusion lasts
 */
export const FUSION_DURATIONS = {
	// The longest of the two affections, extended by half of the other one: a fusion never lasts less than its parts
	PARTS: "parts",

	// The full duration of the result, from its start: the liquid courage, the sleep of a dead drunk character
	RESULT: "result"
} as const;

export type FusionDuration = typeof FUSION_DURATIONS[keyof typeof FUSION_DURATIONS];

/**
 * What two affections give when the second one falls on the first one, in any order
 */
export type AffectionFusion = {
	parts: readonly [Effect, Effect];
	result: Effect;
	duration: FusionDuration;

	// The result relieves the player on purpose (liquid courage, water on a burn): it does not keep the effects of the fusion it replaces
	relief?: boolean;
};

function fusion(first: Effect, second: Effect, result: Effect): AffectionFusion {
	return {
		parts: [first, second],
		result,
		duration: FUSION_DURATIONS.PARTS
	};
}

/**
 * The liquid courage: the fear goes away, and the drunkenness starts again for its whole duration
 */
function liquidCourage(fear: Effect): AffectionFusion {
	return {
		parts: [fear, Effect.DRUNK],
		result: Effect.DRUNK,
		duration: FUSION_DURATIONS.RESULT,
		relief: true
	};
}

/**
 * Every combination of two affections. Two affections absent from this table do not combine: the longest stays,
 * extended by half of the other one, and a fusion always stays when the other affection is not listed with it
 */
export const AFFECTION_FUSIONS: readonly AffectionFusion[] = [
	// Two affections
	fusion(Effect.HURT, Effect.HURT, Effect.INJURED),
	fusion(Effect.HURT, Effect.BURNING, Effect.INJURED),
	fusion(Effect.STARVING, Effect.STARVING, Effect.FAMISHED),
	fusion(Effect.FREEZING, Effect.FREEZING, Effect.HYPOTHERMIA),
	fusion(Effect.SCARED, Effect.SCARED, Effect.TERRIFIED),
	fusion(Effect.SCARED, Effect.LOST, Effect.TERRIFIED),
	{
		parts: [Effect.DRUNK, Effect.DRUNK],
		result: Effect.DEAD_DRUNK,
		duration: FUSION_DURATIONS.RESULT
	},
	fusion(Effect.HURT, Effect.SICK, Effect.INFECTED_WOUND),
	fusion(Effect.SICK, Effect.FREEZING, Effect.FEVERISH),
	fusion(Effect.SICK, Effect.STARVING, Effect.WEAKENED),
	fusion(Effect.LOST, Effect.CONFOUNDED, Effect.ASTRAY),

	// The water puts the fire out, and the cold bites a soaked character harder
	{
		parts: [Effect.SOAKED, Effect.BURNING],
		result: Effect.SOAKED,
		duration: FUSION_DURATIONS.RESULT,
		relief: true
	},
	fusion(Effect.SOAKED, Effect.FREEZING, Effect.HYPOTHERMIA),

	// The thermal shock
	fusion(Effect.FREEZING, Effect.BURNING, Effect.HURT),
	liquidCourage(Effect.SCARED),

	// A fusion and an affection reacting with one of its parts: the result replaces the fusion
	fusion(Effect.INJURED, Effect.SICK, Effect.INFECTED_WOUND),
	fusion(Effect.FEVERISH, Effect.HURT, Effect.INFECTED_WOUND),
	fusion(Effect.FEVERISH, Effect.INJURED, Effect.INFECTED_WOUND),
	fusion(Effect.FEVERISH, Effect.BURNING, Effect.INFECTED_WOUND),
	fusion(Effect.WEAKENED, Effect.HURT, Effect.INFECTED_WOUND),
	fusion(Effect.WEAKENED, Effect.INJURED, Effect.INFECTED_WOUND),
	fusion(Effect.WEAKENED, Effect.STARVING, Effect.FAMISHED),
	fusion(Effect.HYPOTHERMIA, Effect.BURNING, Effect.INJURED),
	fusion(Effect.ASTRAY, Effect.SCARED, Effect.TERRIFIED),
	liquidCourage(Effect.TERRIFIED)
];

function isPartsInOrder(parts: AffectionFusion["parts"], first: Effect, second: Effect): boolean {
	return parts[0] === first && parts[1] === second;
}

/**
 * What the two affections give together, in any order, null when they do not combine
 * @param first
 * @param second
 */
export function findAffectionFusion(first: Effect, second: Effect): AffectionFusion | null {
	return AFFECTION_FUSIONS.find(({ parts }) => isPartsInOrder(parts, first, second) || isPartsInOrder(parts, second, first)) ?? null;
}
