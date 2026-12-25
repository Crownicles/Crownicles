import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import {
	Sound, Sounds
} from "@/src/audio/Sounds";
import {
	caressDance, PET_DANCES, PetDance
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

/** Heard as the pet moves: each stroke of a row one step higher than the last, until it has had enough. */
export function playCaress(pet: OwnedPet, strokesInARow: number): void {
	const hadEnough = strokesInARow >= PET_PATIENCE.STROKES;
	const sound = SOUND_OF_DANCE[caressDance(pet, hadEnough)];
	if (sound) {
		Sounds.playTake(sound, hadEnough ? 0 : strokesInARow - 1);
	}
}
