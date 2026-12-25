import { ExpeditionLocationType } from "ws-packets/src/fromServer/pet/PetRes";
import {
	PET_FEED_RESULTS, PetFeedResult
} from "ws-packets/src/objects/PetFood";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import {
	Sound, Sounds
} from "@/src/audio/Sounds";
import {
	caressDance, feedEncore, PET_DANCES, PetDance
} from "@/src/display/PetDance";
import { PET_PATIENCE } from "@/src/store/usePetPatience";

const SOUND_OF_DANCE: Partial<Record<PetDance, Sound>> = {
	[PET_DANCES.NUZZLE]: "caressNuzzle",
	[PET_DANCES.PURR]: "caressPurr",
	[PET_DANCES.WAG]: "caressWag",
	[PET_DANCES.STRETCH]: "caressStretch",
	[PET_DANCES.MELT]: "caressMelt",
	[PET_DANCES.LEAN]: "caressLean",
	[PET_DANCES.HUFF]: "caressSulk"
};

const TROT_OF_LOCATION: Readonly<Record<ExpeditionLocationType, Sound>> = {
	forest: "trotGrass",
	plains: "trotGrass",
	swamp: "trotGrass",
	mountain: "trotStone",
	ruins: "trotStone",
	cave: "trotStone",
	desert: "trotSand",
	coast: "trotSand"
};

/** Those who fly, swim, crawl or float: no paw of theirs is heard leaving. */
const PAWLESS_SPECIES = new Set([
	11,
	15,
	26,
	27,
	30,
	54,
	58,
	62,
	67,
	69,
	71,
	73,
	74,
	75,
	76,
	77,
	78,
	79,
	80,
	82,
	83,
	85,
	94,
	95,
	99,
	100,
	102,
	103
]);

/** Off on an expedition: small paws, on the ground of the place it goes to. */
export function soundOfDeparture(petTypeId: number, location: ExpeditionLocationType): Sound {
	return PAWLESS_SPECIES.has(petTypeId) ? "petSlips" : TROT_OF_LOCATION[location] ?? "trotGrass";
}

/** How a pet takes what just happened to it, which its emblem acts out. */
export const PET_MOODS = {
	TRIUMPHANT: "triumphant", PUZZLED: "puzzled", LET_DOWN: "letDown"
} as const;
export type PetMood = typeof PET_MOODS[keyof typeof PET_MOODS];

export const SOUND_OF_MOOD: Readonly<Record<PetMood, Sound>> = {
	triumphant: "petTriumph", puzzled: "petPuzzled", letDown: "petLetDown"
};

/** As long as its dance: the better the meal, the more turns. A meal it does not like is turned away from, like a stroke too many. */
export function playMeal(result: PetFeedResult): void {
	if (result === PET_FEED_RESULTS.DISLIKE) {
		Sounds.play("caressSulk");
		return;
	}
	Sounds.playTake("petMeal", feedEncore(result).repeats - 1);
}

/** Heard as the pet moves: each stroke of a row one step higher than the last, until it has had enough. */
export function playCaress(pet: OwnedPet, strokesInARow: number): void {
	const hadEnough = strokesInARow >= PET_PATIENCE.STROKES;
	const sound = SOUND_OF_DANCE[caressDance(pet, hadEnough)];
	if (sound) {
		Sounds.playTake(sound, hadEnough ? 0 : strokesInARow - 1);
	}
}
