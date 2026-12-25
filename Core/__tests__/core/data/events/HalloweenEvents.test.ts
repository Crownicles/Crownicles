import {
	describe, expect, it
} from "vitest";
import hauntedPathEvent from "../../../../resources/events/80.json";
import hauntedHouseEvent from "../../../../resources/events/81.json";
import hauntedPathLink from "../../../../resources/mapLinks/97.json";
import hauntedHouseToMirageLakeLink from "../../../../resources/mapLinks/98.json";
import hauntedHouseToWonderRoadLink from "../../../../resources/mapLinks/99.json";

describe("Halloween events", () => {
	it("uses the seasonal path to enter the haunted house", () => {
		const followPathLinks = Object.values(hauntedPathEvent.possibilities.followPath.outcomes).map(outcome => (outcome as { mapLink?: number }).mapLink);
		expect(followPathLinks.every(mapLink => mapLink === 97)).toBe(true);
		expect(hauntedPathEvent.possibilities.end.outcomes["0"].mapLink).toBe(97);
		expect(Object.values(hauntedPathEvent.possibilities.turnAround.outcomes)
			.every(outcome => (outcome as { mapTypesExcludeDestination?: string[] }).mapTypesExcludeDestination?.includes("hauntedHouse"))).toBe(true);
		expect(hauntedPathLink).toMatchObject({
			startMap: 39,
			endMap: 40,
			forcedImage: "halloween_map"
		});
	});

	it("uses the seasonal exits from the haunted house", () => {
		const exits = Object.values(hauntedHouseEvent.possibilities)
			.flatMap(possibility => Object.values(possibility.outcomes))
			.map(outcome => (outcome as { mapLink?: number }).mapLink)
			.filter((mapLink): mapLink is number => mapLink !== undefined);

		// The house is left by its two seasonal links only, and the outcomes use both of them
		expect(new Set(exits)).toEqual(new Set([98, 99]));
		expect(hauntedHouseToMirageLakeLink).toMatchObject({ startMap: 40, endMap: 14 });
		expect(hauntedHouseToWonderRoadLink).toMatchObject({ startMap: 40, endMap: 21 });
	});
});
