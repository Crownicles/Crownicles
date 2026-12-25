import {
	describe, expect, it
} from "vitest";
import { MapLocationConstants } from "../../src/constants/MapLocationConstants";

describe("MapLocationConstants", () => {
	it("should only list declared map types as settlements", () => {
		const declaredTypes: readonly string[] = Object.values(MapLocationConstants.TYPES);

		expect(MapLocationConstants.SETTLEMENT_TYPES.length).toBeGreaterThan(0);
		expect(MapLocationConstants.SETTLEMENT_TYPES.filter(type => !declaredTypes.includes(type))).toEqual([]);
	});
});
