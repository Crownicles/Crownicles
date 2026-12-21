import {
	describe, expect, it
} from "vitest";
import {
	getAffectionWithFlag, hasAffectionFlag
} from "../../../src/core/alterations/AffectionFlags";
import { Effect } from "../../../../Lib/src/types/Effect";
import { buildPlayer } from "../database/models/PlayerRowFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const MINUTE_MS = 60_000;

function affectedPlayer(affection: Effect, endOffset: number, lastsUntilTrigger = false): ReturnType<typeof buildPlayer> {
	return buildPlayer({
		affectionId: affection.id,
		affectionStartDate: new Date(NOW - MINUTE_MS),
		affectionEndDate: new Date(NOW + endOffset),
		affectionLastsUntilTrigger: lastsUntilTrigger,
		affectionHealthLost: 0
	});
}

describe("affection flags", () => {
	it("reads the flag of the affection while it lasts", () => {
		const player = affectedPlayer(Effect.CONFOUNDED, MINUTE_MS);

		expect(hasAffectionFlag(player, "masksChoices", new Date(NOW))).toBe(true);
		expect(getAffectionWithFlag(player, "masksChoices", new Date(NOW))).toBe(Effect.CONFOUNDED);
	});

	it("keeps the flag while the affection waits for the end of the next event", () => {
		const player = affectedPlayer(Effect.SCARED, -MINUTE_MS, true);

		expect(getAffectionWithFlag(player, "fearful", new Date(NOW))).toBe(Effect.SCARED);
	});

	it("drops the flag once the affection is over", () => {
		const player = affectedPlayer(Effect.CONFOUNDED, MINUTE_MS);

		expect(hasAffectionFlag(player, "masksChoices", new Date(NOW + 2 * MINUTE_MS))).toBe(false);
		expect(getAffectionWithFlag(player, "masksChoices", new Date(NOW + 2 * MINUTE_MS))).toBeNull();
	});

	it("reads the flags a fusion left to the affection that replaced it", () => {
		const terrified = buildPlayer({
			affectionId: Effect.TERRIFIED.id,
			affectionStartDate: new Date(NOW - MINUTE_MS),
			affectionEndDate: new Date(NOW + MINUTE_MS),
			affectionLastsUntilTrigger: false,
			affectionHealthLost: 0,
			affectionInheritedFrom: Effect.ASTRAY.id
		});

		expect(Effect.TERRIFIED.effects.masksChoices).toBeUndefined();
		expect(getAffectionWithFlag(terrified, "masksChoices", new Date(NOW))).toBe(Effect.TERRIFIED);
	});

	it("has no flag the affection does not declare, nor any without affection", () => {
		expect(getAffectionWithFlag(affectedPlayer(Effect.LOST, MINUTE_MS), "fearful", new Date(NOW))).toBeNull();
		expect(hasAffectionFlag(buildPlayer(), "hungry", new Date(NOW))).toBe(false);
	});
});
