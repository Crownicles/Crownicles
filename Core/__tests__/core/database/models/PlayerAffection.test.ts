import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Effect } from "../../../../../Lib/src/types/Effect";
import { NumberChangeReason } from "../../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerHealthAffectedPacket } from "../../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { findBlockingAlteration } from "../../../../src/core/alterations/AlterationBlocking";
import InventorySlot, { InventorySlots } from "../../../../src/core/database/game/models/InventorySlot";
import { ItemEnchantment } from "../../../../../Lib/src/types/ItemEnchantment";
import { AlterationConstants } from "../../../../../Lib/src/constants/AlterationConstants";
import { RespawnConstants } from "../../../../../Lib/src/constants/RespawnConstants";
import {
	AFFECTION_BLOCKING_FLAGS, BLOCKABLE_ACTIONS
} from "../../../../../Lib/src/constants/AlterationBlockingConstants";
import {
	buildPlayer, PlayerValues, setupPlayerRowHarness
} from "./PlayerRowFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 60 * 60 * 1000;

function affection(effect: Effect, endOffset: number, lastsUntilTrigger = false): PlayerValues {
	return {
		affectionId: effect.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + endOffset),
		affectionLastsUntilTrigger: lastsUntilTrigger
	};
}

function activity(effect: Effect, endOffset: number): PlayerValues {
	return {
		effectId: effect.id,
		effectDuration: 60,
		effectEndDate: new Date(NOW + endOffset)
	};
}

describe("Player alteration slots", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("lets a single hit take more of the health of a fragile player, for the warning of the report", () => {
		expect(buildPlayer().getHealthLossCapRatio()).toBe(RespawnConstants.HEALTH_LOSS_CAP_RATIO);
		expect(buildPlayer(affection(Effect.HURT, HOUR_MS)).getHealthLossCapRatio()).toBe(RespawnConstants.FRAGILE_HEALTH_LOSS_CAP_RATIO);
		expect(buildPlayer(affection(Effect.SICK, HOUR_MS)).getHealthLossCapRatio()).toBe(RespawnConstants.HEALTH_LOSS_CAP_RATIO);
	});

	it("has its affection while its time lasts", () => {
		const player = buildPlayer(affection(Effect.HURT, HOUR_MS));

		expect(player.getAffection()).toBe(Effect.HURT);
		expect(player.affectionRemainingTime()).toBe(HOUR_MS);
		expect(player.isAffectionDue()).toBe(false);
	});

	it("keeps its affection past its time until its trigger, with no time left", () => {
		const player = buildPlayer(affection(Effect.HURT, -HOUR_MS, true));

		expect(player.getAffection()).toBe(Effect.HURT);
		expect(player.affectionRemainingTime()).toBe(0);
		expect(player.isAffectionDue()).toBe(false);
	});

	it("no longer has an affection whose time and trigger are over: it only waits for its end", () => {
		const player = buildPlayer(affection(Effect.HURT, -HOUR_MS));

		expect(player.getAffection()).toBeNull();
		expect(player.affectionRemainingTime()).toBe(0);
		expect(player.isAffectionDue()).toBe(true);
	});

	it("has no affection with an empty slot, nor with an activity in it", () => {
		expect(buildPlayer().getAffection()).toBeNull();
		expect(buildPlayer().isAffectionDue()).toBe(false);
		expect(buildPlayer(affection(Effect.OCCUPIED, HOUR_MS)).getAffection()).toBeNull();
	});

	it("has its activity until its end, its state forever", () => {
		expect(buildPlayer(activity(Effect.OCCUPIED, HOUR_MS)).getActivity()).toBe(Effect.OCCUPIED);
		expect(buildPlayer(activity(Effect.OCCUPIED, -HOUR_MS)).getActivity()).toBe(Effect.NO_EFFECT);
		expect(buildPlayer(activity(Effect.NOT_STARTED, -HOUR_MS)).getActivity()).toBe(Effect.NOT_STARTED);
	});

	it("shows its activity first, then its affection", () => {
		expect(buildPlayer({
			...activity(Effect.OCCUPIED, HOUR_MS),
			...affection(Effect.HURT, HOUR_MS)
		}).getShownAlteration()).toBe(Effect.OCCUPIED);
		expect(buildPlayer({
			...activity(Effect.OCCUPIED, -HOUR_MS),
			...affection(Effect.HURT, HOUR_MS)
		}).getShownAlteration()).toBe(Effect.HURT);
		expect(buildPlayer().getShownAlteration()).toBeNull();
	});

	describe("findBlockingAlteration", () => {
		const fight = { action: BLOCKABLE_ACTIONS.RANKED_FIGHT };

		it("lets a player without alteration through", () => {
			expect(findBlockingAlteration(buildPlayer(), fight)).toBeNull();
		});

		it("refuses by the family of the activity, with its remaining time", () => {
			expect(findBlockingAlteration(buildPlayer(activity(Effect.OCCUPIED, HOUR_MS)), fight)).toEqual({
				alteration: Effect.OCCUPIED,
				remainingTime: HOUR_MS
			});
			expect(findBlockingAlteration(buildPlayer(activity(Effect.OCCUPIED, HOUR_MS)), { action: BLOCKABLE_ACTIONS.PET_FEED })).toBeNull();
		});

		it("refuses by the flag of the affection, with its remaining time and why", () => {
			expect(findBlockingAlteration(buildPlayer(affection(Effect.SCARED, HOUR_MS)), fight)).toEqual({
				alteration: Effect.SCARED,
				remainingTime: HOUR_MS,
				affectionRefusal: {
					flag: AFFECTION_BLOCKING_FLAGS.FEARFUL,
					action: BLOCKABLE_ACTIONS.RANKED_FIGHT
				}
			});
		});

		it("lets an affection without the flag through, the city included", () => {
			expect(findBlockingAlteration(buildPlayer(affection(Effect.INJURED, HOUR_MS)), fight)).toBeNull();
			expect(findBlockingAlteration(buildPlayer(affection(Effect.DRUNK, HOUR_MS)), { action: BLOCKABLE_ACTIONS.CITY })).toBeNull();
		});

		it("lets through an affection whose time is over while it waits for its trigger", () => {
			expect(findBlockingAlteration(buildPlayer(affection(Effect.SCARED, -HOUR_MS, true)), fight)).toBeNull();
		});

		it("refuses the states a command declares, whatever it does", () => {
			const consultUnlessDead = {
				action: BLOCKABLE_ACTIONS.CONSULT,
				disallowedEffects: [Effect.DEAD]
			};
			expect(findBlockingAlteration(buildPlayer(activity(Effect.DEAD, HOUR_MS)), consultUnlessDead)?.alteration).toBe(Effect.DEAD);
			expect(findBlockingAlteration(buildPlayer(activity(Effect.DEAD, HOUR_MS)), { action: BLOCKABLE_ACTIONS.CONSULT })).toBeNull();
		});

		it("tells the activity before the affection", () => {
			expect(findBlockingAlteration(buildPlayer({
				...activity(Effect.SLEEPING, HOUR_MS),
				...affection(Effect.SCARED, HOUR_MS)
			}), fight)?.alteration).toBe(Effect.SLEEPING);
		});
	});
});

describe("Player health under an affection", () => {
	const harness = setupPlayerRowHarness();

	function healthShares(response: CrowniclesPacket[]): PlayerHealthAffectedPacket[] {
		return response.filter((packet): packet is PlayerHealthAffectedPacket => packet instanceof PlayerHealthAffectedPacket);
	}

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("makes a hurt player lose half more and tells the share of the affection", async () => {
		harness.row = {
			...harness.row,
			health: 40,
			...affection(Effect.HURT, HOUR_MS)
		};
		const player = harness.caller();
		const response: CrowniclesPacket[] = [];

		const change = await player.addHealth({
			amount: -10, response, reason: NumberChangeReason.BIG_EVENT
		});

		expect(harness.row.health).toBe(25);
		expect(change).toEqual({
			applied: -15,
			share: {
				affectionId: Effect.HURT.id, nominal: -10, affected: -15
			}
		});
		expect(healthShares(response)).toEqual([
			expect.objectContaining({
				keycloakId: player.keycloakId,
				share: change.share
			})
		]);
	});

	it("halves the heal of a sick player", async () => {
		harness.row = {
			...harness.row,
			health: 10,
			...affection(Effect.SICK, HOUR_MS)
		};

		const change = await harness.caller().addHealth({
			amount: 20, response: [], reason: NumberChangeReason.INN_ROOM
		});

		expect(harness.row.health).toBe(20);
		expect(change.applied).toBe(10);
	});

	it("keeps the ratio of the health of an affected player changing class", async () => {
		harness.row = {
			...harness.row,
			health: 10,
			...affection(Effect.INJURED, HOUR_MS)
		};
		const response: CrowniclesPacket[] = [];

		const change = await harness.caller().addHealth({
			amount: 20, response, reason: NumberChangeReason.CLASS
		});

		expect(harness.row.health).toBe(30);
		expect(change).toEqual({ applied: 20 });
		expect(healthShares(response)).toEqual([]);
	});

	it("heals a feverish player better with a frost weapon equipped at the moment of the heal, without curing them", async () => {
		harness.row = {
			...harness.row,
			health: 10,
			...affection(Effect.FEVERISH, HOUR_MS)
		};
		const weaponSlot = vi.spyOn(InventorySlots, "getMainWeaponSlot").mockResolvedValue({ itemEnchantmentId: ItemEnchantment.FROZEN_DAMAGE_1.id } as InventorySlot);

		const change = await harness.caller().addHealth({
			amount: 20, response: [], reason: NumberChangeReason.INN_ROOM
		});

		expect(change.applied).toBe(20 * AlterationConstants.FEVERISH_SOFTENED_HEALING_MULTIPLIER);
		expect(harness.row.affectionId).toBe(Effect.FEVERISH.id);

		weaponSlot.mockResolvedValue({ itemEnchantmentId: ItemEnchantment.BURNED_DAMAGE_1.id } as InventorySlot);
		const changeWithoutFrost = await harness.caller().addHealth({
			amount: 20, response: [], reason: NumberChangeReason.INN_ROOM
		});

		expect(changeWithoutFrost.applied).toBe(20 * AlterationConstants.SICK_HEALING_MULTIPLIER);
		weaponSlot.mockRestore();
	});

	it("reads no weapon for a heal the affection cannot soften", async () => {
		harness.row = {
			...harness.row,
			health: 10,
			...affection(Effect.SICK, HOUR_MS)
		};
		const weaponSlot = vi.spyOn(InventorySlots, "getMainWeaponSlot");

		await harness.caller().addHealth({
			amount: 20, response: [], reason: NumberChangeReason.INN_ROOM
		});

		expect(weaponSlot).not.toHaveBeenCalled();
		weaponSlot.mockRestore();
	});

	it("tells no share when the affection changes nothing", async () => {
		harness.row = {
			...harness.row,
			health: 10,
			...affection(Effect.LOST, HOUR_MS)
		};
		const response: CrowniclesPacket[] = [];

		await harness.caller().addHealth({
			amount: -5, response, reason: NumberChangeReason.SMALL_EVENT
		});

		expect(harness.row.health).toBe(5);
		expect(healthShares(response)).toEqual([]);
	});
});
