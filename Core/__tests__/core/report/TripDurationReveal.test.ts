import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { MapCache } from "../../../src/core/maps/MapCache";
import { MapLocationDataController } from "../../../src/data/MapLocation";
import { revealsTripDuration } from "../../../src/core/report/TripDurationReveal";
import { MapLocationConstants } from "../../../../Lib/src/constants/MapLocationConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";

const CASTLE = 1;
const VILLAGE = 2;
const ISLAND_LINK = 50;
const ROAD_LINK = 60;

describe("revealsTripDuration", () => {
	beforeEach(() => {
		vi.spyOn(MapLocationDataController.instance, "getById").mockImplementation(id => id === CASTLE
			? { type: MapLocationConstants.TYPES.CASTLE_THRONE } as never
			: undefined);
		vi.spyOn(MapCache, "allPveMapLinks", "get").mockReturnValue([ISLAND_LINK]);
	});
	afterEach(() => vi.restoreAllMocks());

	it("always tells how long the first road from the castle is, and those of the island", () => {
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(false);
		expect(revealsTripDuration(CASTLE, ROAD_LINK)).toBe(true);
		expect(revealsTripDuration(VILLAGE, ISLAND_LINK)).toBe(true);
	});

	it.each([true, false])("leaves any other road to chance (%s)", drawn => {
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(drawn);
		expect(revealsTripDuration(VILLAGE, ROAD_LINK)).toBe(drawn);
	});
});
