import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import Player from "../../../src/core/database/game/models/Player";
import { applyOutcomeEffectUnderLock } from "../../../src/data/events/PossibilityOutcome";
import * as CookedRemedies from "../../../src/core/alterations/CookedRemedies";
import { COOKED_REMEDY_AVAILABILITIES } from "../../../../Lib/src/constants/AlterationConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { runInFakeTransaction as underLock } from "../../core/FakeTransaction";
import {
	PlayerValues, setupPlayerRowHarness, useLogsDatabase
} from "../../core/database/models/PlayerRowFixture";

const NOW = Date.UTC(2026, 11, 24, 12);
const HOUR_MS = 3_600_000;

const harness = setupPlayerRowHarness();

function playerWith(values: PlayerValues): Player {
	harness.row = {
		...harness.row,
		...values
	};
	return harness.caller();
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	useLogsDatabase({
		...harness.logs,
		logAlteration: vi.fn().mockResolvedValue(undefined)
	});
	vi.spyOn(CookedRemedies, "getCookedRemedyLocation").mockResolvedValue({
		availability: COOKED_REMEDY_AVAILABILITIES.IN_INVENTORY, potionId: 100
	});
	vi.spyOn(Player.prototype, "save").mockImplementation(function(this: Player) {
		harness.row = { ...this.get({ plain: true }) };
		return Promise.resolve(this);
	});
});

describe("applyOutcomeEffectUnderLock: affection and lost time", () => {
	it("gives the affection and makes the player lose the time", async () => {
		const player = playerWith({});

		const result = await underLock(() => applyOutcomeEffectUnderLock({
			effect: Effect.WELL_FED.id, lostTime: 75
		}, player, []));

		expect(harness.row).toMatchObject({
			affectionId: Effect.WELL_FED.id,
			effectId: Effect.OCCUPIED.id,
			effectDuration: 75
		});
		expect(result.effect).toEqual({
			name: Effect.WELL_FED.id, time: Effect.WELL_FED.timeMinutes
		});
		expect(result.affectionNotice?.activity?.id).toBe(Effect.OCCUPIED.id);
	});

	it("only tells the lost time when the affection changes nothing", async () => {
		const wounded: PlayerValues = {
			affectionId: Effect.HURT.id,
			affectionStartDate: new Date(NOW - HOUR_MS),
			affectionEndDate: new Date(NOW + HOUR_MS)
		};

		expect(await underLock(() => applyOutcomeEffectUnderLock({
			effect: Effect.WELL_FED.id, lostTime: 75
		}, playerWith(wounded), []))).toEqual({
			effect: {
				name: Effect.OCCUPIED.id, time: 75
			}
		});
		expect(await underLock(() => applyOutcomeEffectUnderLock({ effect: Effect.WELL_FED.id }, playerWith({
			...wounded,
			effectId: Effect.NO_EFFECT.id
		}), []))).toEqual({});
	});

	it("leaves the travel going with an affection alone", async () => {
		await underLock(() => applyOutcomeEffectUnderLock({ effect: Effect.SOAKED.id }, playerWith({}), []));

		expect(harness.row).toMatchObject({
			affectionId: Effect.SOAKED.id, effectId: Effect.NO_EFFECT.id
		});
	});
});
