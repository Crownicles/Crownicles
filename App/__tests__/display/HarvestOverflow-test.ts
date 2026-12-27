import { GardenSnapshot } from "ws-packets/src/objects/Garden";
import { harvestOverflow } from "@/src/components/HomeGarden";

function plot(slot: number, plantId: 1 | 2, isReady = true): GardenSnapshot["plots"][number] {
	return {
		slot, plantId, isReady, growthProgress: 1, readyAtTimestamp: 0
	};
}

function stored(plantId: 1 | 2, quantity: number): GardenSnapshot["plantStorage"][number] {
	return {
		plantId, quantity, maxCapacity: 3
	};
}

describe("the plants a harvest would compost for want of room", () => {
	it("counts only the ripe plants beyond what is left of their own storage", () => {
		expect(harvestOverflow({
			plots: [
				plot(0, 1),
				plot(1, 1),
				plot(2, 2),
				plot(3, 1, false)
			],
			plantStorage: [stored(1, 2), stored(2, 0)]
		})).toBe(1);
	});
	it("says nothing when everything fits, or when nothing is ripe", () => {
		expect(harvestOverflow({
			plots: [plot(0, 1)], plantStorage: [stored(1, 2)]
		})).toBe(0);
		expect(harvestOverflow({
			plots: [plot(0, 1, false)], plantStorage: [stored(1, 3)]
		})).toBe(0);
	});
});
