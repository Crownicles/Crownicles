import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { hasRoomForPlants } from "../../../src/core/utils/PlantDeliveryUtils";
import { InventoryInfos } from "../../../src/core/database/game/models/InventoryInfo";
import { Homes } from "../../../src/core/database/game/models/Home";
import { PlayerPlantSlots } from "../../../src/core/database/game/models/PlayerPlantSlot";
import { HomePlantStorages } from "../../../src/core/database/game/models/HomePlantStorage";
import {
	PlantConstants, PlantId
} from "../../../../Lib/src/constants/PlantConstants";

const PLAYER_ID = 1;
const PLANTS = [PlantId.COMMON_HERB, PlantId.GOLDEN_CLOVER];

/** A bag whose slots are taken or not, and a home with a garden or none. */
function givenPlayer(slotsTaken: boolean[], withHome: boolean): void {
	vi.spyOn(InventoryInfos, "getOfPlayer").mockResolvedValue({ plantSlots: slotsTaken.length } as Awaited<ReturnType<typeof InventoryInfos.getOfPlayer>>);
	vi.spyOn(PlayerPlantSlots, "getPlantSlots").mockResolvedValue(slotsTaken.map(taken => ({ isEmpty: () => !taken })) as unknown as Awaited<ReturnType<typeof PlayerPlantSlots.getPlantSlots>>);
	vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(withHome
		? {
			id: 1,
			getLevel: () => ({
				features: {
					gardenPlots: 1, gardenPlantStorageCapacity: 5
				}
			})
		} as unknown as Awaited<ReturnType<typeof Homes.getOfPlayer>>
		: null);
}

describe("room for plants", () => {
	beforeEach(() => vi.restoreAllMocks());

	it("is there for every plant while a slot is empty, and for none once they are all taken", async () => {
		givenPlayer([true, false], false);
		expect(await hasRoomForPlants(PLAYER_ID, PLANTS)).toEqual([true, true]);
		givenPlayer([true, true], false);
		expect(await hasRoomForPlants(PLAYER_ID, PLANTS)).toEqual([false, false]);
	});

	it("depends on each plant once the bag is linked to the chest of the home", async () => {
		givenPlayer([true, true], true);
		vi.spyOn(PlantConstants, "hasHomeStorageLink").mockReturnValue(true);
		vi.spyOn(HomePlantStorages, "getRoomFor").mockImplementation((_homeId, plantId) => Promise.resolve(plantId === PLANTS[0] ? 2 : 0));
		expect(await hasRoomForPlants(PLAYER_ID, PLANTS)).toEqual([true, false]);
	});
});
