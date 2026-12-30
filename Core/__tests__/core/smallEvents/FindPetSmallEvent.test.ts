import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { smallEventFuncs } from "../../../src/core/smallEvents/findPet";
import { PetEntities } from "../../../src/core/database/game/models/PetEntity";
import {
	Guild, Guilds
} from "../../../src/core/database/game/models/Guild";
import * as FoodUtils from "../../../src/core/utils/FoodUtils";
import * as SkyZone from "../../../src/core/sky/SkyZone";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import {
	PET_ENTITY_GIVE_RETURN, PetConstants
} from "../../../../Lib/src/constants/PetConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { SmallEventFindPetPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventFindPetPacket";
import {
	createTestPlayer, packetOf, runSmallEvent, useSmallEventHarness
} from "./SmallEventHarness";

describe("find pet small event, meat of a pet that cannot be kept", () => {
	useSmallEventHarness();
	let giveFood: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		giveFood = vi.spyOn(FoodUtils, "giveFoodToGuild").mockResolvedValue(undefined);
		vi.spyOn(SkyZone, "isAuroraNightOnRoad").mockResolvedValue(false);
	});

	async function findPet(situation: {
		given: PET_ENTITY_GIVE_RETURN; hasGuild: boolean; draw: boolean;
	}): Promise<SmallEventFindPetPacket> {
		vi.spyOn(PetEntities, "generateRandomPetEntityNotGuild").mockReturnValue({
			typeId: 1, sex: "m", giveToPlayer: () => Promise.resolve(situation.given)
		} as never);
		vi.spyOn(Guilds, "getById").mockResolvedValue(situation.hasGuild ? { id: 1 } as Guild : null);
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(situation.draw);
		return packetOf((await runSmallEvent(smallEventFuncs, createTestPlayer())).response, SmallEventFindPetPacket);
	}

	it("gives the guild the meat the story tells about", async () => {
		const packet = await findPet({
			given: PET_ENTITY_GIVE_RETURN.NO_SLOT, hasGuild: true, draw: true
		});

		expect(packet).toMatchObject({
			isPetReceived: false, isPetFood: true
		});
		expect(giveFood).toHaveBeenCalledWith(expect.any(Array), expect.anything(), PetConstants.PET_FOOD.CARNIVOROUS_FOOD, 1, NumberChangeReason.SMALL_EVENT);
	});

	it.each([
		["the draw is lost", {
			given: PET_ENTITY_GIVE_RETURN.NO_SLOT, hasGuild: true, draw: false
		}],
		["the player has no guild", {
			given: PET_ENTITY_GIVE_RETURN.NO_SLOT, hasGuild: false, draw: true
		}],
		["the pet is kept", {
			given: PET_ENTITY_GIVE_RETURN.GUILD, hasGuild: true, draw: true
		}]
	])("neither tells nor gives any meat when %s", async (_case, situation) => {
		expect((await findPet(situation)).isPetFood).toBe(false);
		expect(giveFood).not.toHaveBeenCalled();
	});
});
