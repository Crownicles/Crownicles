import {
	describe, expect, it
} from "vitest";
import {
	getAffectionWithFlag, hasAffectionFlag, hasEatenRationDuringAffection
} from "../../../src/core/alterations/AffectionFlags";
import { advanceAffection } from "../../../src/core/alterations/PlayerAlterations";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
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

describe("ration eaten during a hunger", () => {
	it.each([
		["before the hunger", -2 * MINUTE_MS, false],
		["during the hunger", -MINUTE_MS / 2, true]
	])("stays %s once time is skipped", (_when, eatenOffset, expected) => {
		const player = affectedPlayer(Effect.STARVING, MINUTE_MS);
		player.rationEatenAt = new Date(NOW + eatenOffset);
		expect(hasEatenRationDuringAffection(player)).toBe(expected);

		advanceAffection(player, asMilliseconds(120 * MINUTE_MS));

		expect(hasEatenRationDuringAffection(player)).toBe(expected);
	});

	it("does not invent a ration for a player who never ate one", () => {
		const player = affectedPlayer(Effect.STARVING, MINUTE_MS);

		advanceAffection(player, asMilliseconds(MINUTE_MS));

		expect(hasEatenRationDuringAffection(player)).toBe(false);
	});
});
