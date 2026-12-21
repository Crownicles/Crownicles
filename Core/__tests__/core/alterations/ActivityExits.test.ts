import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import Player from "../../../src/core/database/game/models/Player";
import {
	catchUpSleepUnderLock, computeSetOffCost, getCatchUpSleepMinutes, getForcedWakeTiredness, setOffUnderLock, wakeUpUnderLock
} from "../../../src/core/alterations/ActivityExits";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_END_CAUSES, AlterationConstants, SET_OFF_REFUSALS
} from "../../../../Lib/src/constants/AlterationConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { PlayerAffectionHealthLostPacket } from "../../../../Lib/src/packets/events/PlayerAffectionHealthLostPacket";
import { PlayerHealthAffectedPacket } from "../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { runInFakeTransaction as underLock } from "../FakeTransaction";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import {
	PlayerValues, setupPlayerRowHarness, useLogsDatabase
} from "../database/models/PlayerRowFixture";

// The sheet asks where to find the cooked remedies, which reads the inventory and the recipes: none known here
vi.mock("../../../src/core/alterations/CookedRemedies", async importOriginal => ({
	...await importOriginal<typeof import("../../../src/core/alterations/CookedRemedies")>(),
	getCookedRemedyLocation: vi.fn((_player: unknown, remedy: string) => Promise.resolve({
		remedy, potionId: 0, availability: "recipeUnknown"
	}))
}));

const NOW = Date.UTC(2026, 10, 21, 12);
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const harness = setupPlayerRowHarness();

function playerWith(values: PlayerValues): Player {
	harness.row = {
		...harness.row,
		...values
	};
	return harness.caller();
}

function inActivity(activity: Effect, minutes: number, minutesLeft: number): PlayerValues {
	return {
		effectId: activity.id,
		effectDuration: minutes,
		effectEndDate: new Date(NOW + minutesLeft * MINUTE_MS)
	};
}

function affected(affection: Effect, endOffset: number): PlayerValues {
	return {
		affectionId: affection.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + endOffset),
		affectionLastsUntilTrigger: false,
		affectionHealthLost: 0
	};
}

function notice(response: CrowniclesPacket[] = []): {
	response: CrowniclesPacket[]; notify: boolean; date: Date;
} {
	return {
		response,
		notify: true,
		date: new Date(NOW)
	};
}

function travelLeft(minutes: number): void {
	vi.spyOn(TravelTime, "getTravelDataSimplified").mockReturnValue({
		travelStartTime: asMilliseconds(NOW - HOUR_MS),
		travelEndTime: asMilliseconds(NOW + minutes * MINUTE_MS + 30 * MINUTE_MS),
		effectStartTime: asMilliseconds(NOW),
		effectEndTime: asMilliseconds(NOW + 30 * MINUTE_MS),
		effectDuration: asMilliseconds(30 * MINUTE_MS),
		effectRemainingTime: asMilliseconds(30 * MINUTE_MS),
		playerTravelledTime: asMilliseconds(HOUR_MS)
	});
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	useLogsDatabase({
		...harness.logs,
		logAlteration: vi.fn().mockResolvedValue(undefined),
		logTimeWarp: vi.fn().mockResolvedValue(undefined)
	});
	vi.spyOn(Player.prototype, "save").mockImplementation(function(this: Player) {
		harness.row = { ...this.get({ plain: true }) };
		for (const field of this.changed() || []) {
			this.changed(field as keyof Player, false);
		}
		return Promise.resolve(this);
	});
	const emptyActivity = async (player: Player): Promise<void> => {
		player.effectId = Effect.NO_EFFECT.id;
		player.effectDuration = 0;
		await player.save();
	};
	vi.spyOn(TravelTime, "clearActivity").mockImplementation(emptyActivity);
	vi.spyOn(TravelTime, "removeEffect").mockImplementation(emptyActivity);
});

describe("wakeUpUnderLock", () => {
	it("settles an expired burn before a direct wake replaces it with tiredness", async () => {
		const player = playerWith({
			...inActivity(Effect.SLEEPING, 120, 120),
			...affected(Effect.BURNING, -MINUTE_MS),
			health: 40, affectionHealthLost: 1
		});
		vi.spyOn(player, "getSofteningWeaponEnchantmentId").mockResolvedValue(null);
		const due = Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING) - 1;
		const response: CrowniclesPacket[] = [];

		await underLock(() => wakeUpUnderLock(player, notice(response)));

		expect(harness.row).toMatchObject({ health: 40 - due, affectionId: Effect.TIRED.id, affectionHealthLost: 0 });
		expect(response.filter(packet => packet instanceof PlayerAffectionHealthLostPacket)).toMatchObject([{ healthLost: due }]);
		expect(response.filter(packet => packet instanceof PlayerAlterationEndedPacket)).toMatchObject([
			{ alterationId: Effect.BURNING.id, cause: ALTERATION_END_CAUSES.NATURAL },
			{ alterationId: Effect.SLEEPING.id, cause: ALTERATION_END_CAUSES.FORCED_WAKE }
		]);
		expect(harness.missionUpdates.filter(update => update.missionId === "recoverAlteration")).toHaveLength(2);
	});

	it("ends the sleep, gives back the health of the time slept only and leaves the player tired for twice the sleep skipped", async () => {
		const player = playerWith({
			health: 10,
			...inActivity(Effect.SLEEPING, 180, 120)
		});
		const response: CrowniclesPacket[] = [];

		const awake = await underLock(() => wakeUpUnderLock(player, notice(response)));

		const healthSlept = Math.round(player.getMaxHealth() * AlterationConstants.SLEEP_HEALTH_RATIO_PER_HOUR);
		expect(awake).toEqual({
			affection: Effect.TIRED,
			endDate: new Date(NOW + 4 * HOUR_MS)
		});
		expect(harness.row).toMatchObject({
			effectId: Effect.NO_EFFECT.id,
			health: 10 + healthSlept,
			affectionId: Effect.TIRED.id,
			affectionLastsUntilTrigger: true
		});
		expect(TravelTime.removeEffect).toHaveBeenCalledWith(expect.anything(), NumberChangeReason.FORCED_WAKE);
		expect(response.filter(packet => packet instanceof PlayerAlterationEndedPacket)).toEqual([
			expect.objectContaining({
				alterationId: Effect.SLEEPING.id,
				cause: ALTERATION_END_CAUSES.FORCED_WAKE,
				healthRecovered: healthSlept,
				remainingAffectionId: Effect.TIRED.id
			})
		]);
		expect(response.filter(packet => packet instanceof PlayerAffectionFallenPacket)).toEqual([
			expect.objectContaining({
				sheet: expect.objectContaining({ affectionId: Effect.TIRED.id })
			})
		]);
	});

	it("does not cure the drunkenness: only the natural end of the sleep does", async () => {
		const player = playerWith({
			...inActivity(Effect.SLEEPING, 180, 30),
			...affected(Effect.DRUNK, 3 * HOUR_MS)
		});
		const response: CrowniclesPacket[] = [];

		await underLock(() => wakeUpUnderLock(player, notice(response)));

		expect(harness.row.affectionId).toBe(Effect.DRUNK.id);
		expect(response.find(packet => packet instanceof PlayerAffectionFallenPacket)).toMatchObject({
			previousAffectionId: Effect.DRUNK.id,
			sheet: {
				affectionId: Effect.DRUNK.id,
				endTime: NOW + 3 * HOUR_MS + 30 * MINUTE_MS
			}
		});
	});

	it("leaves a dead drunk character woken up early drunk, for half of the tiredness longer", async () => {
		const player = playerWith({
			...inActivity(Effect.SLEEPING, AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES, 170),
			...affected(Effect.DEAD_DRUNK, 210 * MINUTE_MS)
		});
		const response: CrowniclesPacket[] = [];

		await underLock(() => wakeUpUnderLock(player, notice(response)));

		expect(harness.row.affectionId).toBe(Effect.DRUNK.id);
		expect(harness.row.affectionEndDate).toEqual(new Date(NOW + (210 + 170) * MINUTE_MS));
		expect(response.filter(packet => packet instanceof PlayerAlterationEndedPacket).map(packet => packet.alterationId)).toEqual([Effect.SLEEPING.id]);
		expect(response.find(packet => packet instanceof PlayerAffectionFallenPacket)).toMatchObject({
			previousAffectionId: Effect.DEAD_DRUNK.id,
			sheet: {
				affectionId: Effect.DRUNK.id,
				endTime: NOW + (210 + 170) * MINUTE_MS
			}
		});
	});

	it("refuses to wake up a player who is not asleep anymore", async () => {
		const player = playerWith(inActivity(Effect.SLEEPING, 180, -1));

		expect(await underLock(() => wakeUpUnderLock(player, notice()))).toBeNull();
		expect(Player.prototype.save).not.toHaveBeenCalled();
		expect(getForcedWakeTiredness(player, new Date(NOW))).toBe(0);
	});
});

describe("falling asleep while tired", () => {
	it("sleeps off the tiredness: its remaining time plus three hours, and the tiredness ends", async () => {
		const player = playerWith(affected(Effect.TIRED, 100 * MINUTE_MS));

		await underLock(() => TravelTime.applyEffect(player, Effect.SLEEPING, 0, { reason: NumberChangeReason.SMALL_EVENT }));

		expect(harness.row).toMatchObject({
			effectId: Effect.SLEEPING.id,
			effectDuration: 100 + AlterationConstants.TIRED_MINIMUM_EXTRA_SLEEP_MINUTES,
			affectionId: Effect.NO_EFFECT.id
		});
	});

	it("adds the sleep of the outcome instead when it is longer than three hours", async () => {
		const player = playerWith(affected(Effect.TIRED, 100 * MINUTE_MS));

		await underLock(() => TravelTime.applyEffect(player, Effect.SLEEPING, 300, { reason: NumberChangeReason.BIG_EVENT }));

		expect(harness.row.effectDuration).toBe(400);
	});

	it("sleeps as asked without tiredness", async () => {
		const player = playerWith(affected(Effect.HURT, 100 * MINUTE_MS));

		await underLock(() => TravelTime.applyEffect(player, Effect.SLEEPING, 60, { reason: NumberChangeReason.BIG_EVENT }));

		expect(harness.row).toMatchObject({
			effectDuration: 60,
			affectionId: Effect.HURT.id
		});
	});
});

describe("computeSetOffCost", () => {
	it("costs health per hour of travel left, rounded up", () => {
		travelLeft(90);
		const player = playerWith({
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 30)
		});

		expect(computeSetOffCost(player, new Date(NOW))).toEqual({
			nominalHealthCost: Math.ceil(AlterationConstants.SET_OFF_HEALTH_COST_PER_HOUR * 1.5),
			healthCost: Math.ceil(AlterationConstants.SET_OFF_HEALTH_COST_PER_HOUR * 1.5),
			canSetOff: true
		});
	});

	it("costs more to a fragile player", () => {
		travelLeft(360);
		const player = playerWith({
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 30),
			...affected(Effect.HURT, HOUR_MS)
		});

		expect(computeSetOffCost(player, new Date(NOW)).healthCost).toBe(Math.ceil(30 * AlterationConstants.FRAGILE_HEALTH_LOSS_MULTIPLIER));
	});

	it("costs nothing to a player who is not travelling", () => {
		const player = playerWith({
			startTravelDate: new Date(0),
			...inActivity(Effect.FEET_HURT, 110, 30)
		});

		expect(computeSetOffCost(player, new Date(NOW)).healthCost).toBe(0);
	});

	it("is refused when the health does not exceed the cost", () => {
		travelLeft(600);
		const player = playerWith({
			health: 50,
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 30)
		});

		expect(computeSetOffCost(player, new Date(NOW)).canSetOff).toBe(false);
	});
});

describe("setOffUnderLock", () => {
	it("ends the sore feet, takes the health shown and leaves the player slow for the time the sore feet had left", async () => {
		travelLeft(360);
		const player = playerWith({
			health: 50,
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 40)
		});
		const shownCost = computeSetOffCost(player, new Date(NOW)).healthCost;

		const result = await underLock(() => setOffUnderLock(player, notice()));

		expect(result).toEqual({
			healthLost: shownCost,
			after: {
				affection: Effect.SLOW,
				endDate: new Date(NOW + 40 * MINUTE_MS)
			}
		});
		expect(harness.row).toMatchObject({
			effectId: Effect.NO_EFFECT.id,
			health: 50 - shownCost,
			affectionId: Effect.SLOW.id,
			affectionLastsUntilTrigger: true
		});
		expect(TravelTime.removeEffect).toHaveBeenCalledWith(expect.anything(), NumberChangeReason.SET_OFF);
	});

	it("takes from a fragile player the cost shown, Fragile included, before the slowness arrives", async () => {
		travelLeft(360);
		const player = playerWith({
			health: 50,
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 40),
			...affected(Effect.HURT, 30 * MINUTE_MS)
		});
		const shownCost = computeSetOffCost(player, new Date(NOW)).healthCost;

		const response: CrowniclesPacket[] = [];
		const result = await underLock(() => setOffUnderLock(player, notice(response)));

		expect(response.some(packet => packet instanceof PlayerHealthAffectedPacket)).toBe(false);
		expect(shownCost).toBe(Math.ceil(30 * AlterationConstants.FRAGILE_HEALTH_LOSS_MULTIPLIER));
		expect(harness.row.health).toBe(50 - shownCost);
		expect(result).toMatchObject({
			healthLost: shownCost,
			extraDamage: { affectionId: Effect.HURT.id, amount: 15 },
			after: {
				affection: Effect.HURT,
				endDate: new Date(NOW + (30 + 20) * MINUTE_MS)
			}
		});
	});

	it("refuses without changing anything when the health does not exceed the cost: it never kills", async () => {
		travelLeft(600);
		const player = playerWith({
			health: 50,
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 40)
		});

		const result = await underLock(() => setOffUnderLock(player, notice()));

		expect(result).toEqual({
			refusal: SET_OFF_REFUSALS.NOT_ENOUGH_HEALTH,
			cost: {
				nominalHealthCost: 50,
				healthCost: 50,
				canSetOff: false
			}
		});
		expect(Player.prototype.save).not.toHaveBeenCalled();
		expect(harness.row).toMatchObject({
			effectId: Effect.FEET_HURT.id,
			health: 50
		});
	});

	it("leaves at least one health", async () => {
		travelLeft(588);
		const player = playerWith({
			health: 50,
			startTravelDate: new Date(NOW - HOUR_MS),
			...inActivity(Effect.FEET_HURT, 110, 40)
		});

		await underLock(() => setOffUnderLock(player, notice()));

		expect(harness.row.health).toBe(1);
	});

	it("refuses a player whose feet no longer hurt", async () => {
		const player = playerWith(inActivity(Effect.OCCUPIED, 110, 40));

		expect(await underLock(() => setOffUnderLock(player, notice()))).toEqual({ refusal: SET_OFF_REFUSALS.NOT_SORE_FEET });
		expect(harness.row.effectId).toBe(Effect.OCCUPIED.id);
	});
});

describe("time potions during an activity", () => {
	it("cannot be drunk while asleep nor fishing, but can during an occupation or without activity", () => {
		expect(playerWith(inActivity(Effect.SLEEPING, 180, 60)).canShortenActivityWithTimePotion()).toBe(false);
		expect(playerWith(inActivity(Effect.FISHED, 5, 3)).canShortenActivityWithTimePotion()).toBe(false);
		expect(playerWith(inActivity(Effect.OCCUPIED, 60, 30)).canShortenActivityWithTimePotion()).toBe(true);
		expect(playerWith(inActivity(Effect.SLEEPING, 180, -1)).canShortenActivityWithTimePotion()).toBe(true);
	});
});

describe("catching up the sleep in a bed during its cooldown", () => {
	const duringCooldown = { lastBedUsedAt: new Date(NOW - HomeConstants.BED_COOLDOWN_MS / 2) };

	it("lets a tired player sleep half of the remaining tiredness, the sleep they skipped", () => {
		const player = playerWith({
			...duringCooldown,
			...affected(Effect.TIRED, 4 * HOUR_MS)
		});

		expect(getCatchUpSleepMinutes(player, new Date(NOW))).toBe(120);
	});

	it("gives a normal night out of the cooldown, and nothing to a player who is not tired or has nothing to catch up", () => {
		expect(getCatchUpSleepMinutes(playerWith({
			lastBedUsedAt: new Date(NOW - HomeConstants.BED_COOLDOWN_MS - 1),
			...affected(Effect.TIRED, 4 * HOUR_MS)
		}), new Date(NOW))).toBeNull();
		expect(getCatchUpSleepMinutes(playerWith({
			...duringCooldown,
			...affected(Effect.HURT, 4 * HOUR_MS)
		}), new Date(NOW))).toBeNull();
		expect(getCatchUpSleepMinutes(playerWith({
			...duringCooldown,
			...affected(Effect.TIRED, -MINUTE_MS),
			affectionLastsUntilTrigger: true
		}), new Date(NOW))).toBeNull();
	});

	it("ends the tiredness as the player falls asleep, without health, other cure nor new cooldown", async () => {
		const player = playerWith({
			health: 20,
			...duringCooldown,
			...affected(Effect.TIRED, 4 * HOUR_MS)
		});
		const response: CrowniclesPacket[] = [];

		const minutes = await underLock(() => catchUpSleepUnderLock(player, {
			notice: notice(response), reason: NumberChangeReason.HOME_BED
		}));

		expect(minutes).toBe(120);
		expect(harness.row).toMatchObject({
			health: 20,
			lastBedUsedAt: duringCooldown.lastBedUsedAt,
			affectionId: Effect.NO_EFFECT.id,
			effectId: Effect.SLEEPING.id,
			effectDuration: 120
		});
		expect(response.filter(packet => packet instanceof PlayerAlterationEndedPacket)).toEqual([
			expect.objectContaining({
				alterationId: Effect.TIRED.id,
				cause: ALTERATION_END_CAUSES.BED
			})
		]);
	});

	it("gains no time when waking up then going back to bed at once: the sleep skipped comes back", async () => {
		const player = playerWith({
			...duringCooldown,
			...inActivity(Effect.SLEEPING, 180, 90)
		});
		await underLock(() => wakeUpUnderLock(player, notice()));

		await underLock(() => catchUpSleepUnderLock(harness.caller(), {
			notice: notice(), reason: NumberChangeReason.INN_ROOM
		}));

		expect(harness.row.effectDuration).toBe(90);
	});

	it("does nothing for a player with no sleep to catch up", async () => {
		const player = playerWith(affected(Effect.TIRED, 4 * HOUR_MS));

		expect(await underLock(() => catchUpSleepUnderLock(player, {
			notice: notice(), reason: NumberChangeReason.HOME_BED
		}))).toBeNull();
		expect(Player.prototype.save).not.toHaveBeenCalled();
	});
});
