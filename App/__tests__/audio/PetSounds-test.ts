import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { PET_FEED_RESULTS } from "ws-packets/src/objects/PetFood";
import {
	playCaress, playMeal, soundOfDeparture
} from "@/src/audio/PetSounds";
import { Sounds } from "@/src/audio/Sounds";
import takes from "../../assets/audio/takes.json";
import { PET_PATIENCE } from "@/src/store/usePetPatience";

const DOG = 1;
const CAT = 3;

function pet(typeId: number): OwnedPet {
	return {
		typeId, nickname: "", rarity: 1, sex: "m", loveLevel: 1, force: 1, feedDelay: 1, iridescent: false
	};
}

describe("sound of a caress", () => {
	const playTake = jest.spyOn(Sounds, "playTake").mockImplementation(() => undefined);

	beforeEach(() => playTake.mockClear());

	it("climbs one step with each stroke of a row, in the manner of the species, until it sulks", () => {
		for (let stroke = 1; stroke <= PET_PATIENCE.STROKES; stroke++) {
			playCaress(pet(CAT), stroke);
		}

		const climbed = Array.from({ length: PET_PATIENCE.STROKES - 1 }, (_, step) => ["caressPurr", step]);
		expect(playTake.mock.calls).toEqual([...climbed, ["caressSulk", 0]]);
		expect(takes.caressPurr).toHaveLength(climbed.length);
	});

	it("wags for a dog and purrs for a cat", () => {
		playCaress(pet(CAT), 1);
		playCaress(pet(DOG), 1);

		expect(playTake.mock.calls.map(([sound]) => sound)).toEqual(["caressPurr", "caressWag"]);
	});
});

describe("sound of a trip and of a meal", () => {
	const PARROT = 54;

	it("trots away on the ground of the place, unless it has no paws to be heard", () => {
		expect(soundOfDeparture(DOG, "forest")).toBe("trotGrass");
		expect(soundOfDeparture(DOG, "cave")).toBe("trotStone");
		expect(soundOfDeparture(DOG, "coast")).toBe("trotSand");
		expect(soundOfDeparture(PARROT, "cave")).toBe("petSlips");
	});

	it("tells a meal for as many turns as the pet dances, and sulks at one it does not like", () => {
		const playTake = jest.spyOn(Sounds, "playTake").mockImplementation(() => undefined);
		const play = jest.spyOn(Sounds, "play").mockImplementation(() => undefined);
		playTake.mockClear();

		playMeal(PET_FEED_RESULTS.HAPPY);
		playMeal(PET_FEED_RESULTS.VERY_VERY_HAPPY);
		playMeal(PET_FEED_RESULTS.DISLIKE);

		expect(playTake.mock.calls).toEqual([["petMeal", 0], ["petMeal", 2]]);
		expect(play).toHaveBeenCalledWith("caressSulk");
		expect(takes.petMeal).toHaveLength(3);
	});
});
