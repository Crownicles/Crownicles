import {
	afterEach, describe, expect, it, vi
} from "vitest";
import {
	memorizeLethalAlterationUnderLock, reapplyLethalAlterationUnderLock
} from "../../../src/core/death/LethalAlteration";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { Effect } from "../../../../Lib/src/types/Effect";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { asPlayer } from "../ModelStubs";
import * as AffectionSheet from "../../../src/core/alterations/AffectionSheet";

function deadPlayer(deathEffectId: string | null = null, deathEffectLostTime = 0): ReturnType<typeof asPlayer> {
	return asPlayer({
		deathEffectId,
		deathEffectLostTime,
		save: vi.fn().mockResolvedValue(undefined)
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("memorizeLethalAlterationUnderLock", () => {
	it("keeps the alteration of the lethal outcome and its lost time, and saves them", async () => {
		const player = deadPlayer();

		await memorizeLethalAlterationUnderLock(player, {
			effect: Effect.OCCUPIED, lostTime: 45
		});

		expect(player).toMatchObject({
			deathEffectId: Effect.OCCUPIED.id, deathEffectLostTime: 45
		});
		expect(player.save).toHaveBeenCalled();
	});

	it("forgets a former alteration when the lethal outcome has none", async () => {
		const player = deadPlayer(Effect.HURT.id, 30);

		await memorizeLethalAlterationUnderLock(player, {
			effect: Effect.NO_EFFECT, lostTime: 30
		});

		expect(player).toMatchObject({
			deathEffectId: null, deathEffectLostTime: 0
		});
	});
});

describe("reapplyLethalAlterationUnderLock", () => {
	it("gives back the memorized alteration with its lost time, and forgets it", async () => {
		const applyEffect = vi.spyOn(TravelTime, "applyEffect").mockResolvedValue(undefined);
		const player = deadPlayer(Effect.OCCUPIED.id, 45);

		expect(await reapplyLethalAlterationUnderLock(player, [])).toEqual({
			effect: Effect.OCCUPIED, lostTime: 45
		});

		expect(applyEffect).toHaveBeenCalledWith(player, Effect.OCCUPIED, 45, { reason: NumberChangeReason.RESPAWN, response: expect.any(Array) });
		expect(player).toMatchObject({
			deathEffectId: null, deathEffectLostTime: 0
		});
		expect(player.save).toHaveBeenCalled();
	});

	it("gives back nothing when no alteration was memorized", async () => {
		const applyEffect = vi.spyOn(TravelTime, "applyEffect").mockResolvedValue(undefined);

		expect(await reapplyLethalAlterationUnderLock(deadPlayer(), [])).toBeNull();
		expect(applyEffect).not.toHaveBeenCalled();
	});

	it("tells the sheet of an affection given back, which meets the affection kept through the death", async () => {
		vi.spyOn(TravelTime, "applyEffect").mockResolvedValue(undefined);
		const tellFallenAffection = vi.spyOn(AffectionSheet, "tellFallenAffection").mockResolvedValue(undefined);
		const player = deadPlayer(Effect.HURT.id, 0);
		const response: [] = [];

		await reapplyLethalAlterationUnderLock(player, response);

		expect(tellFallenAffection).toHaveBeenCalledWith(player, Effect.HURT, response, null);
	});
});
