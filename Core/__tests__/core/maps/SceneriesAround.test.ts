import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import { Scenery } from "../../../../Lib/src/types/Biome";
import type Player from "../../../src/core/database/game/models/Player";
import { Maps } from "../../../src/core/maps/Maps";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import {
	MapLocation, MapLocationDataController
} from "../../../src/data/MapLocation";

const VALLEY_OF_KINGS = 7;
const MARSHY_ROAD = 13;
const THE_DUNE = 19;

function location(mapId: number): MapLocation {
	const mapLocation = MapLocationDataController.instance.getById(mapId);
	if (!mapLocation) {
		throw new Error(`Unknown map ${mapId}`);
	}
	return mapLocation;
}

function travelling(startMap: number, endMap: number, progress: number): Player {
	vi.spyOn(Maps, "isOnContinent").mockReturnValue(true);
	vi.spyOn(TravelTime, "getTravelProgress").mockReturnValue(progress);
	return {
		getPreviousMap: () => location(startMap),
		getDestination: () => location(endMap)
	} as Player;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("sceneries of the map locations", () => {
	it.each<[string, number, Scenery[]]>([
		["a beach of the desert is both", THE_DUNE, ["desert", "coast"]],
		["a road through the marshes is a swamp", MARSHY_ROAD, ["swamp"]],
		["the cellars under a city are not a scenery", MapConstants.LOCATIONS_IDS.CLAIRE_DE_VILLE, ["settlement"]],
		["the caves of a mountain are not a scenery", MapConstants.LOCATIONS_IDS.MOUNT_CELESTRUM, ["mountain"]]
	])("%s", (_reason, mapId, sceneries) => {
		expect(location(mapId).getSceneries()).toEqual(sceneries);
	});

	it("gives at least one scenery to every location of the continent", () => {
		const locations = MapLocationDataController.instance.getWithAttributes([MapConstants.MAP_ATTRIBUTES.CONTINENT1]);
		expect(locations.length).toBeGreaterThan(20);
		expect(locations.filter(mapLocation => mapLocation.getSceneries().length === 0)).toEqual([]);
	});
});

describe("Maps.getSceneriesAround", () => {
	it.each<[string, number, Scenery[]]>([
		["the departure", 0, ["desert", "ruins"]],
		["the departure until halfway", 0.49, ["desert", "ruins"]],
		["the destination from halfway", 0.5, ["desert", "coast"]],
		["the destination", 1, ["desert", "coast"]]
	])("follows %s", (_reason, progress, sceneries) => {
		expect(Maps.getSceneriesAround(travelling(VALLEY_OF_KINGS, THE_DUNE, progress))).toEqual(sceneries);
	});

	it("gives none outside the continent", () => {
		const player = travelling(VALLEY_OF_KINGS, THE_DUNE, 0);
		vi.mocked(Maps.isOnContinent).mockReturnValue(false);
		expect(Maps.getSceneriesAround(player)).toEqual([]);
	});
});
