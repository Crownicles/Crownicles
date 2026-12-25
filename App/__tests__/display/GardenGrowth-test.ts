import {
	plotGrowth, withRipenedPlots
} from "@/src/display/GardenGrowth";
import { GardenSnapshot } from "ws-packets/src/objects/Garden";

jest.mock("@/src/AppIcons", () => ({ AppIcons: { getIconOrNull: (): null => null } }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string, options?: object): string => `${key}${options ? JSON.stringify(options) : ""}` } }));

const NOW = 1_800_000_000_000;
const HOUR_SECONDS = 3_600;

function garden(readyInSeconds: number, plantId = 1): GardenSnapshot {
	return {
		plots: [
			{
				slot: 0, plantId, growthProgress: 0.5, isReady: false, readyAtTimestamp: plantId ? NOW / 1_000 + readyInSeconds : 0
			}
		],
		plantStorage: [],
		hasSeed: false,
		seedPlantId: 0,
		totalPlots: 1,
		accessMode: "full",
		wateringAvailableAt: null,
		eligibility: {
			canHarvest: false, canPlantSeed: false, canWaterGarden: false, canCompost: false
		}
	};
}

describe("the growth of a plant", () => {
	it("says in how long it will be ready", () => {
		const text = plotGrowth(garden(4 * HOUR_SECONDS).plots[0], NOW);
		expect(text).toContain("app:city.garden.readyIn");
		expect(text).toContain("app:adventure.duration.hours");
	});

	it("counts a long wait in days", () => {
		expect(plotGrowth(garden(50 * HOUR_SECONDS).plots[0], NOW)).toContain("daysHours");
	});

	it("becomes harvestable once the time has passed, without reloading", () => {
		const ripe = withRipenedPlots(garden(-1), NOW);
		expect(plotGrowth(ripe.plots[0], NOW)).toBe("app:city.garden.ready");
		expect(ripe.eligibility.canHarvest).toBe(true);
	});

	it("leaves a growing plant and an empty plot alone", () => {
		for (const described of [garden(HOUR_SECONDS), garden(0, 0)]) {
			expect(withRipenedPlots(described, NOW)).toBe(described);
		}
	});
});
