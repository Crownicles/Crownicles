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

/** Whatever its species, a pet speaks with the guitar; only the things around it, such as its bowl, make a noise. */
const SOUND_OF_DANCE: Partial<Record<PetDance, Sound>> = {
	[PET_DANCES.NUZZLE]: "caressNuzzle",
	[PET_DANCES.PURR]: "caressPurr",
	[PET_DANCES.WAG]: "caressWag",
	[PET_DANCES.STRETCH]: "caressStretch",
	[PET_DANCES.MELT]: "caressMelt",
	[PET_DANCES.LEAN]: "caressLean",
	[PET_DANCES.HUFF]: "caressSulk"
};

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
