import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { PET_FEED_RESULTS, PetFeedResult } from "ws-packets/src/objects/PetFood";

/**
 * How a pet reacts to attention.
 *
 * A species always celebrates a meal and answers a stroke the same way, so its manners become
 * familiar, and it says no with the same move whatever it is refusing.
 */
export const PET_DANCES = {
	HOP: "hop",
	WIGGLE: "wiggle",
	SPIN: "spin",
	BOUNCE: "bounce",
	SWAY: "sway",
	POUNCE: "pounce",
	NUZZLE: "nuzzle",
	PURR: "purr",
	WAG: "wag",
	STRETCH: "stretch",
	MELT: "melt",
	LEAN: "lean",
	HUFF: "huff",
	SNIFF: "sniff"
} as const;
export type PetDance = typeof PET_DANCES[keyof typeof PET_DANCES];

export type DanceFrames = { lift: readonly number[]; drift: readonly number[]; tilt: readonly number[]; scale: readonly number[] };

/** Every dance is written on the same six keyframes, and starts and ends on the resting pose so it can repeat. */
export const DANCE_TIMELINE = [0, 0.2, 0.4, 0.6, 0.8, 1] as const;
const STILL = [0, 0, 0, 0, 0, 0] as const;
const STEADY = [1, 1, 1, 1, 1, 1] as const;

const DANCE_FRAMES = {
	hop: { lift: [0, -22, 0, -14, 0, 0], drift: STILL, tilt: STILL, scale: [1, 1, 0.9, 1, 0.94, 1] },
	wiggle: { lift: STILL, drift: [0, -7, 7, -6, 3, 0], tilt: [0, -14, 14, -10, 5, 0], scale: STEADY },
	spin: { lift: [0, -8, -12, -8, 0, 0], drift: STILL, tilt: [0, 110, 230, 320, 360, 360], scale: STEADY },
	bounce: { lift: [0, -14, 0, -7, 0, 0], drift: STILL, tilt: STILL, scale: [1, 1.12, 0.82, 1.08, 0.93, 1] },
	sway: { lift: STILL, drift: [0, -16, 16, -11, 5, 0], tilt: [0, -7, 7, -5, 2, 0], scale: STEADY },
	pounce: { lift: [0, -9, -20, 0, -5, 0], drift: [0, 12, 24, 7, -4, 0], tilt: [0, -9, -16, 5, 0, 0], scale: [1, 1.06, 1.14, 0.9, 1.03, 1] },
	nuzzle: { lift: STILL, drift: [0, 6, -4, 5, -2, 0], tilt: [0, 9, -6, 7, -2, 0], scale: [1, 1.05, 1.02, 1.05, 1.01, 1] },
	purr: { lift: [0, -2, 2, -2, 1, 0], drift: [0, -2, 2, -2, 1, 0], tilt: STILL, scale: [1, 1.04, 0.99, 1.04, 1.01, 1] },
	wag: { lift: STILL, drift: [0, -5, 5, -4, 2, 0], tilt: [0, -12, 12, -9, 4, 0], scale: STEADY },
	stretch: { lift: [0, -4, -7, -3, 0, 0], drift: [0, -4, -7, -2, 0, 0], tilt: [0, -7, -12, -4, 0, 0], scale: [1, 1.07, 1.11, 1.03, 1, 1] },
	melt: { lift: [0, 3, 6, 4, 1, 0], drift: STILL, tilt: [0, 5, 10, 6, 2, 0], scale: [1, 0.97, 0.94, 0.97, 1, 1] },
	lean: { lift: [0, -3, -2, -3, 0, 0], drift: [0, 8, 11, 6, 2, 0], tilt: [0, 7, 11, 6, 2, 0], scale: STEADY },
	huff: { lift: [0, -3, -1, -2, 0, 0], drift: [0, -12, -17, -12, -5, 0], tilt: [0, -16, -22, -14, -5, 0], scale: [1, 0.97, 0.94, 0.96, 0.99, 1] },
	sniff: { lift: [0, 2, 0, 2, 6, 0], drift: [0, -10, -13, -10, -4, 0], tilt: [0, -14, -9, -14, -6, 0], scale: [1, 1, 1.03, 1, 0.93, 1] }
} as const satisfies Record<PetDance, DanceFrames>;

/** A meal is celebrated; a stroke is answered in a quieter register, where the pet leans into the hand. */
const SPECIES_FEASTS = [PET_DANCES.HOP, PET_DANCES.WIGGLE, PET_DANCES.SPIN, PET_DANCES.BOUNCE, PET_DANCES.SWAY, PET_DANCES.POUNCE] as const;
const SPECIES_CARESSES = [PET_DANCES.NUZZLE, PET_DANCES.PURR, PET_DANCES.WAG, PET_DANCES.STRETCH, PET_DANCES.MELT, PET_DANCES.LEAN] as const;

/** How each species answers a stroke, so that a dog wags and a cat purrs; one unknown to this app takes its turn in the catalogue. */
const CARESS_OF_SPECIES = new Map<number, PetDance>(Object.entries({
	/** The cats, small and big. */
	[PET_DANCES.PURR]: [3, 4, 56, 57, 60],

	/** Whatever has a tail to say it with. */
	[PET_DANCES.WAG]: [1, 2, 16, 20, 28, 35, 45, 55, 64, 65, 66, 73, 74, 77, 82],

	/** Muzzles, horns and whiskers pushed in the hand. */
	[PET_DANCES.NUZZLE]: [5, 6, 7, 8, 9, 13, 17, 18, 29, 32, 36, 37, 38, 40, 41, 47, 51, 63, 87, 88, 89, 93, 96, 98],

	/** Long necks and wings. */
	[PET_DANCES.STRETCH]: [10, 11, 12, 15, 19, 26, 27, 33, 34, 53, 54, 58, 59, 62, 68, 83, 92, 94, 95, 97],

	/** The slow and the soft. */
	[PET_DANCES.MELT]: [14, 22, 23, 30, 31, 39, 43, 67, 69, 71, 75, 76, 78, 79, 85, 100],

	/** The heavy, the proud and the strange, who only come nearer. */
	[PET_DANCES.LEAN]: [21, 24, 25, 42, 44, 46, 48, 49, 50, 52, 61, 70, 72, 80, 81, 84, 86, 90, 91, 99, 101, 102, 103]
}).flatMap(([dance, species]) => species.map(typeId => [typeId, dance as PetDance] as const)));

function speciesIndex(pet: OwnedPet, catalogueSize: number): number {
	return Math.abs(pet.typeId) % catalogueSize;
}

/** A meal the pet did not enjoy is turned away from, exactly as one stroke too many is. */
export function feastDance(pet: OwnedPet, result: PetFeedResult): PetDance {
	return result === PET_FEED_RESULTS.DISLIKE ? PET_DANCES.HUFF : SPECIES_FEASTS[speciesIndex(pet, SPECIES_FEASTS.length)];
}

export function caressDance(pet: OwnedPet, hadEnough = false): PetDance {
	if (hadEnough) {
		return PET_DANCES.HUFF;
	}
	return CARESS_OF_SPECIES.get(pet.typeId) ?? SPECIES_CARESSES[speciesIndex(pet, SPECIES_CARESSES.length)];
}

export function feastFrames(pet: OwnedPet, result: PetFeedResult): DanceFrames {
	return DANCE_FRAMES[feastDance(pet, result)];
}

export function caressFrames(pet: OwnedPet, hadEnough = false): DanceFrames {
	return DANCE_FRAMES[caressDance(pet, hadEnough)];
}

/** Every species noses an empty bowl the same way before its shoulders drop; the bowl sits on the side the emoji faces. */
export const EMPTY_BOWL_FRAMES: DanceFrames = DANCE_FRAMES[PET_DANCES.SNIFF];

/** Stamping from one foot to the other, while the pet waits to be sent off. */
export const IMPATIENCE_FRAMES: DanceFrames = { lift: [0, -6, 0, -6, 0, 0], drift: STILL, tilt: [0, -8, 0, 8, 0, 0], scale: [1, 1.03, 0.95, 1.03, 0.97, 1] };

/** A pet let down lowers its head and shrinks away, and stays that way: these frames end off the resting pose. */
export const HEARTBROKEN_FRAMES: DanceFrames = { lift: [0, 2, 4, 6, 7, 7], drift: [0, -2, -4, -6, -7, -7], tilt: [0, -5, -9, -12, -13, -13], scale: [1, 0.98, 0.96, 0.94, 0.93, 0.93] };

/** A departure called off for free only earns a puzzled tilt of the head. */
export const PUZZLED_FRAMES: DanceFrames = { lift: [0, -2, -3, -3, -2, -2], drift: STILL, tilt: [0, 8, 14, 14, 12, 12], scale: STEADY };

/** Every species comes home from a successful trip bounding with joy. */
export const TRIUMPH_FRAMES: DanceFrames = DANCE_FRAMES[PET_DANCES.HOP];

/** How much the meal pleased the pet decides how long it keeps dancing, and how much it sparkles. */
const FEED_ENCORES = {
	[PET_FEED_RESULTS.DISLIKE]: { repeats: 1, sparkles: 0 },
	[PET_FEED_RESULTS.HAPPY]: { repeats: 1, sparkles: 1 },
	[PET_FEED_RESULTS.VERY_HAPPY]: { repeats: 2, sparkles: 2 },
	[PET_FEED_RESULTS.VERY_VERY_HAPPY]: { repeats: 3, sparkles: 3 }
} as const satisfies Record<PetFeedResult, { repeats: number; sparkles: number }>;

export function feedEncore(result: PetFeedResult): { repeats: number; sparkles: number } {
	return FEED_ENCORES[result];
}
