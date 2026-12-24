import { GameNotice } from "ws-packets/src/fromServer/common/GameNoticeRes";
import { ItemRarity } from "ws-packets/src/objects/ItemRarity";
import {
	soundOfFoundItem, soundOfNotice
} from "@/src/audio/FoundSounds";

function received(pet: Partial<Extract<GameNotice, { type: "petReceived" }>>): GameNotice {
	return {
		type: "petReceived", petTypeId: 1, petSex: "f", place: "player", ...pet
	};
}

describe("sound of a find", () => {
	it("has a tune of its own from epic on, and only the latch below", () => {
		expect(soundOfFoundItem(ItemRarity.SPECIAL)).toBe("unlocked");
		expect(soundOfFoundItem(ItemRarity.EPIC)).toBe("foundEpic");
		expect(soundOfFoundItem(ItemRarity.LEGENDARY)).toBe("foundLegendary");
		expect(soundOfFoundItem(ItemRarity.MYTHICAL)).toBe("foundMythical");
	});

	it("welcomes a rare pet with the same tune, wherever it settles", () => {
		expect(soundOfNotice(received({ petRarity: ItemRarity.LEGENDARY }))).toBe("foundLegendary");
		expect(soundOfNotice(received({
			petRarity: ItemRarity.MYTHICAL, place: "shelter"
		}))).toBe("foundMythical");
		expect(soundOfNotice(received({ petRarity: ItemRarity.COMMON }))).toBe("success");
	});

	it("does not celebrate a pet there was no room for, nor guess the rarity an older server keeps quiet", () => {
		expect(soundOfNotice(received({
			petRarity: ItemRarity.MYTHICAL, place: "nowhere"
		}))).toBe("notice");
		expect(soundOfNotice(received({}))).toBe("success");
	});
});
