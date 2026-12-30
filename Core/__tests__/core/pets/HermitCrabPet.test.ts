import {
	readFileSync
} from "node:fs";
import { resolve } from "node:path";
import {
	describe, expect, it
} from "vitest";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { ItemRarity } from "../../../../Lib/src/constants/ItemConstants";
import { PET_EXPEDITION_PREFERENCES } from "../../../../Lib/src/constants/PetExpeditionPreferences";

type PetData = {
	rarity: ItemRarity;
	diet?: string;
	force: number;
	speed: number;
	feedDelay: number;
	tags: string[];
};

const hermitCrabData = JSON.parse(
	readFileSync(resolve(__dirname, "../../../resources/pets/104.json"), "utf8")
) as PetData;

describe("hermit crab pet", () => {
	it("is a common, weak and slow aquatic pet without a restrictive diet", () => {
		expect(PetConstants.PETS.HERMIT_CRAB).toBe(104);
		expect(hermitCrabData).toMatchObject({
			rarity: ItemRarity.COMMON,
			force: 1,
			speed: 2,
			feedDelay: 3,
			tags: [PetConstants.TAGS.AQUATIC]
		});
		expect(hermitCrabData.diet).toBeUndefined();
	});

	it("does its best in fights and prefers coastal expeditions", () => {
		const behavior = PetConstants.PET_BEHAVIORS.find(entry => entry.petIds.includes(PetConstants.PETS.HERMIT_CRAB));

		expect(behavior?.behaviorId).toBe(FightConstants.FIGHT_ACTIONS.PET.TRIES_TO_HELP);
		expect(PET_EXPEDITION_PREFERENCES[PetConstants.PETS.HERMIT_CRAB]).toEqual({
			liked: ["coast", "swamp"],
			disliked: ["desert", "mountain"]
		});
	});
});
