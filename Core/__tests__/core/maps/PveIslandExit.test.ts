import {
	afterEach, beforeEach, describe, expect, it
} from "vitest";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";
import type { Player } from "../../../src/core/database/game/models/Player";
import { MapCache } from "../../../src/core/maps/MapCache";
import { Maps } from "../../../src/core/maps/Maps";
import { MapLinkDataController } from "../../../src/data/MapLink";

const {
	CONTINENT1, MAIN_CONTINENT, PVE_EXIT, PVE_ISLAND, PVE_ISLAND_ENTRY
} = MapConstants.MAP_ATTRIBUTES;

function isLeavingFrom(startAttribute: string, endAttribute: string): boolean[] {
	return MapLinkDataController.instance.getFromAttributeToAttribute(startAttribute, endAttribute)
		.map(mapLink => Maps.isLeavingPveIsland({ mapLinkId: mapLink.id } as Player));
}

describe("Maps.isLeavingPveIsland", () => {
	const previousLinks = MapCache.pveIslandExitMapLinks;

	beforeEach(() => {
		MapCache.pveIslandExitMapLinks = MapCache.computePveIslandExitMapLinks();
	});

	afterEach(() => {
		MapCache.pveIslandExitMapLinks = previousLinks;
	});

	it("is true on every road from the island to the pier", () => {
		const roads = isLeavingFrom(PVE_ISLAND, PVE_EXIT);
		expect(roads.length).toBeGreaterThan(0);
		expect(roads.every(Boolean)).toBe(true);
	});

	it.each([
		["the boat to the island", MAIN_CONTINENT, PVE_ISLAND_ENTRY],
		["the first road of the island", PVE_ISLAND_ENTRY, PVE_ISLAND],
		["the roads of the island", PVE_ISLAND, PVE_ISLAND],
		["the boat back to the continent", PVE_EXIT, CONTINENT1]
	])("is false on %s", (_name, startAttribute, endAttribute) => {
		const roads = isLeavingFrom(startAttribute, endAttribute);
		expect(roads.length).toBeGreaterThan(0);
		expect(roads.some(Boolean)).toBe(false);
	});
});
