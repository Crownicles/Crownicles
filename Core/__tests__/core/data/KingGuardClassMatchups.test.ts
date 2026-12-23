import {
	describe, expect, it
} from "vitest";
import { getKingGuardClassMatchup } from "../../../src/data/KingGuardClassMatchups";
import { KingGuardDataController } from "../../../src/data/KingGuard";

const guardClassIds = [...new Set(KingGuardDataController.instance.getAll().map(guard => guard.classId))];

describe("King guards class matchups", () => {
	it("covers every class of the guards, each row being centered so that it does not shift the rating of the player", () => {
		for (const playerClassId of guardClassIds) {
			const matchups = guardClassIds.map(guardClassId => getKingGuardClassMatchup(playerClassId, guardClassId));

			expect(matchups.every(Number.isInteger), `class ${playerClassId}`).toBe(true);
			expect(matchups.some(matchup => matchup !== 0), `class ${playerClassId}`).toBe(true);
			expect(Math.abs(matchups.reduce((total, matchup) => total + matchup, 0)), `class ${playerClassId}`).toBeLessThanOrEqual(guardClassIds.length);
		}
	});

	it("gives no advantage to the players of a class without estimated matchups", () => {
		expect(getKingGuardClassMatchup(0, guardClassIds[0])).toBe(0);
	});
});
