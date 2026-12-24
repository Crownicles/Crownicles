import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import Player from "../../../src/core/database/game/models/Player";
import {
	applyAffectionUnderLock,
	applySpreadHealthLossUnderLock,
	cureAffectionUnderLock,
	easeAffectionUnderLock,
	endAlterationUnderLock,
	endFinishedAlterationsUnderLock,
	onDestinationChosenUnderLock,
	onEventEndedUnderLock,
	sleepOffTiredness
} from "../../../src/core/alterations/PlayerAlterations";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import { Maps } from "../../../src/core/maps/Maps";
import * as CookedRemediesService from "../../../src/core/alterations/CookedRemedies";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { Scenery } from "../../../../Lib/src/types/Biome";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import InventorySlot, { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_END_CAUSES, ALTERATION_REMEDIES, ALTERATION_SLOTS, AlterationConstants, COOKED_REMEDIES, COOKED_REMEDY_AVAILABILITIES
} from "../../../../Lib/src/constants/AlterationConstants";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerAffectionHealthLostPacket } from "../../../../Lib/src/packets/events/PlayerAffectionHealthLostPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { runInFakeTransaction as underLock } from "../FakeTransaction";
import {
	PlayerValues, setupPlayerRowHarness, useLogsDatabase
} from "../database/models/PlayerRowFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const harness = setupPlayerRowHarness();
const logAlteration = vi.fn().mockResolvedValue(undefined);

function weaponEnchantment(itemEnchantmentId: string | null): void {
	vi.spyOn(InventorySlots, "getMainWeaponSlot").mockResolvedValue({ itemEnchantmentId } as InventorySlot);
}

function playerWith(values: PlayerValues): Player {
	harness.row = {
		...harness.row,
		...values
	};
	return harness.caller();
}

function affected(affection: Effect, startOffset: number, endOffset: number, lastsUntilTrigger = false): PlayerValues {
	return {
		affectionId: affection.id,
		affectionStartDate: new Date(NOW + startOffset),
		affectionEndDate: new Date(NOW + endOffset),
		affectionLastsUntilTrigger: lastsUntilTrigger,
		affectionHealthLost: 0
	};
}

function endPackets(response: CrowniclesPacket[]): PlayerAlterationEndedPacket[] {
	return response.filter((packet): packet is PlayerAlterationEndedPacket => packet instanceof PlayerAlterationEndedPacket);
}

function recoveries(): number {
	return harness.missionUpdates.filter(update => update.missionId === "recoverAlteration").length;
}

function notice(response: CrowniclesPacket[]): {
	response: CrowniclesPacket[]; notify: boolean; date: Date;
} {
	return {
		response,
		notify: true,
		date: new Date(NOW)
	};
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	useLogsDatabase({
		...harness.logs,
		logAlteration
	});
	logAlteration.mockClear();

	// A save persists the row the next lock reads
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
	weaponEnchantment(null);
	vi.spyOn(TravelTime, "removeEffect").mockImplementation(emptyActivity);
});

describe("applyAffectionUnderLock", () => {
	it("puts the affection in its slot for its duration, until the end of the next event at least", async () => {
		const player = playerWith({});

		await underLock(() => applyAffectionUnderLock(player, Effect.HURT, {
			date: new Date(NOW), reason: NumberChangeReason.BIG_EVENT
		}));

		expect(harness.row).toMatchObject({
			affectionId: Effect.HURT.id,
			affectionStartDate: new Date(NOW),
			affectionEndDate: new Date(NOW + Effect.HURT.timeMinutes * MINUTE_MS),
			affectionEndPending: true,
			affectionLastsUntilTrigger: true,
			affectionHealthLost: 0
		});
		expect(logAlteration).toHaveBeenCalledWith(player.keycloakId, Effect.HURT.id, NumberChangeReason.BIG_EVENT, Effect.HURT.timeMinutes);
	});

	it("keeps the longest of two affections, extended by half of the other one", async () => {
		const player = playerWith(affected(Effect.SICK, -HOUR_MS, 100 * MINUTE_MS));

		await underLock(() => applyAffectionUnderLock(player, Effect.SCARED, {
			date: new Date(NOW), reason: NumberChangeReason.SMALL_EVENT
		}));

		expect(harness.row).toMatchObject({
			affectionId: Effect.SICK.id,
			affectionStartDate: new Date(NOW - HOUR_MS),
			affectionEndDate: new Date(NOW + 100 * MINUTE_MS + Effect.SCARED.timeMinutes * MINUTE_MS / 2),
			affectionLastsUntilTrigger: true
		});
	});

	it("replaces a shorter affection by the new one, which starts now", async () => {
		const player = playerWith(affected(Effect.SCARED, -5 * MINUTE_MS, 10 * MINUTE_MS));

		await underLock(() => applyAffectionUnderLock(player, Effect.HURT, {
			date: new Date(NOW), reason: NumberChangeReason.SMALL_EVENT
		}));

		expect(harness.row).toMatchObject({
			affectionId: Effect.HURT.id,
			affectionStartDate: new Date(NOW),
			affectionEndDate: new Date(NOW + Effect.HURT.timeMinutes * MINUTE_MS + 5 * MINUTE_MS)
		});
	});
});

describe("applyAffectionUnderLock: fusions", () => {
	it("fuses two affections and remembers the fusion the result replaced, for its effects", async () => {
		const player = playerWith(affected(Effect.INJURED, -HOUR_MS, 400 * MINUTE_MS));

		const result = await underLock(() => applyAffectionUnderLock(player, Effect.SICK, {
			date: new Date(NOW), reason: NumberChangeReason.BIG_EVENT
		}));

		expect(result).toBe(Effect.INFECTED_WOUND);
		expect(harness.row).toMatchObject({
			affectionId: Effect.INFECTED_WOUND.id,
			affectionStartDate: new Date(NOW),
			affectionEndDate: new Date(NOW + (400 + Effect.SICK.timeMinutes / 2) * MINUTE_MS),
			affectionInheritedFrom: Effect.INJURED.id
		});
		expect(harness.caller().getAffectionEffects()?.maxHealthRatio).toBe(AlterationConstants.INJURED_MAX_HEALTH_RATIO);
		expect(logAlteration).toHaveBeenCalledWith(player.keycloakId, Effect.SICK.id, NumberChangeReason.BIG_EVENT, Effect.SICK.timeMinutes);
	});

	it("lasts the given duration instead of the usual one", async () => {
		const player = playerWith({});

		await underLock(() => applyAffectionUnderLock(player, Effect.TIRED, {
			date: new Date(NOW), reason: NumberChangeReason.IGNORE, duration: asMilliseconds(40 * MINUTE_MS)
		}));

		expect(harness.row.affectionEndDate).toEqual(new Date(NOW + 40 * MINUTE_MS));
		expect(logAlteration).toHaveBeenCalledWith(player.keycloakId, Effect.TIRED.id, NumberChangeReason.IGNORE, 40);
	});

	it("puts a dead drunk character to sleep", async () => {
		const player = playerWith(affected(Effect.DRUNK, -HOUR_MS, 3 * HOUR_MS));

		await underLock(() => applyAffectionUnderLock(player, Effect.DRUNK, {
			date: new Date(NOW), reason: NumberChangeReason.BIG_EVENT
		}));

		expect(harness.row).toMatchObject({
			affectionId: Effect.DEAD_DRUNK.id,
			affectionEndDate: new Date(NOW + Effect.DEAD_DRUNK.timeMinutes * MINUTE_MS),
			effectId: Effect.SLEEPING.id,
			effectDuration: AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES,
			effectEndDate: new Date(NOW + AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES * MINUTE_MS)
		});
	});

	it("does not put a dead drunk character to sleep again when another affection falls on them", async () => {
		const player = playerWith(affected(Effect.DEAD_DRUNK, -HOUR_MS, 2 * HOUR_MS));

		await underLock(() => applyAffectionUnderLock(player, Effect.SCARED, {
			date: new Date(NOW), reason: NumberChangeReason.SMALL_EVENT
		}));

		expect(harness.row.affectionId).toBe(Effect.DEAD_DRUNK.id);
		expect(harness.row.effectId).not.toBe(Effect.SLEEPING.id);
	});
});

describe("cold caught in wet clothes", () => {
	async function dry(sceneries: Scenery[], isCaught: boolean, values: PlayerValues = {}): Promise<CrowniclesPacket[]> {
		vi.spyOn(Maps, "getSceneriesAround").mockReturnValue(sceneries);
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(isCaught);
		vi.spyOn(CookedRemediesService, "getCookedRemedyLocation").mockResolvedValue({
			availability: COOKED_REMEDY_AVAILABILITIES.IN_INVENTORY, potionId: 100
		});
		const response: CrowniclesPacket[] = [];
		await underLock(() => endFinishedAlterationsUnderLock(playerWith({
			...affected(Effect.SOAKED, -HOUR_MS, -MINUTE_MS),
			...values
		}), notice(response)));
		return response;
	}

	it.each([
		[["mountain", "forest"], Effect.FREEZING],
		[["swamp"], Effect.SICK],
		[["coast", "plains"], Effect.SICK]
	] as [Scenery[], Effect][])("catches in %s what this scenery gives, and tells it", async (sceneries, caught) => {
		const response = await dry(sceneries, true);

		expect(harness.row).toMatchObject({
			affectionId: caught.id, affectionStartDate: new Date(NOW)
		});
		expect(endPackets(response)).toEqual([expect.objectContaining({
			alterationId: Effect.SOAKED.id, caughtAffectionId: caught.id
		})]);
		expect(endPackets(response)[0].remainingAffectionId).toBeUndefined();
		expect(response.some(packet => packet instanceof PlayerAffectionFallenPacket && packet.sheet.affectionId === caught.id)).toBe(true);
	});

	it.each([
		["the draw spares the player", ["mountain"], false],
		["the city shelters them", ["mountain", "settlement"], true],
		["the desert dries them", ["desert", "coast"], true],
		["nothing around is cold", ["plains"], true],
		["the scenery is unknown", [], true]
	] as [string, Scenery[], boolean][])("catches nothing when %s", async (_reason, sceneries, isCaught) => {
		const response = await dry(sceneries, isCaught);

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(endPackets(response)[0].caughtAffectionId).toBeUndefined();
	});

	it("catches nothing once dried by a remedy, nor after another affection", async () => {
		vi.spyOn(Maps, "getSceneriesAround").mockReturnValue(["mountain"]);
		vi.spyOn(RandomUtils.crowniclesRandom, "bool").mockReturnValue(true);
		await underLock(() => cureAffectionUnderLock(playerWith(affected(Effect.SOAKED, -MINUTE_MS, HOUR_MS)), ALTERATION_REMEDIES.BED, notice([])));
		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);

		await underLock(() => endFinishedAlterationsUnderLock(playerWith(affected(Effect.CONFOUNDED, -HOUR_MS, -MINUTE_MS)), notice([])));
		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
	});
});

describe("beneficial affection", () => {
	it("leaves a harmful affection untouched, its trigger already met included", async () => {
		const before = affected(Effect.HURT, -HOUR_MS, HOUR_MS);
		const player = playerWith(before);

		const result = await underLock(() => applyAffectionUnderLock(player, Effect.WELL_FED, {
			date: new Date(NOW), reason: NumberChangeReason.BIG_EVENT
		}));

		expect(result).toBe(Effect.HURT);
		expect(harness.row).toMatchObject(before);
		expect(logAlteration).not.toHaveBeenCalled();
	});

	it("gives health back at its natural end, told once, and is no recovery", async () => {
		const player = playerWith({
			...affected(Effect.WELL_FED, -4 * HOUR_MS, -MINUTE_MS),
			health: 10
		});
		const expected = Math.round(player.getMaxHealth() * AlterationConstants.WELL_FED_HEALTH_RATIO);
		const response: CrowniclesPacket[] = [];

		await underLock(() => endFinishedAlterationsUnderLock(player, notice(response)));

		expect(expected).toBeGreaterThan(0);
		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(harness.row.health).toBe(10 + expected);
		expect(endPackets(response)).toEqual([expect.objectContaining({
			alterationId: Effect.WELL_FED.id, healthRecovered: expected
		})]);
		expect(recoveries()).toBe(0);
	});

	it("gives nothing back when another affection cuts the digestion short, nor to a dead player", async () => {
		const player = playerWith({
			...affected(Effect.WELL_FED, -HOUR_MS, HOUR_MS),
			health: 10
		});
		await underLock(() => applyAffectionUnderLock(player, Effect.SCARED, {
			date: new Date(NOW), reason: NumberChangeReason.BIG_EVENT
		}));

		expect(harness.row).toMatchObject({
			affectionId: Effect.SCARED.id, health: 10
		});

		const dead = playerWith({
			...affected(Effect.WELL_FED, -4 * HOUR_MS, -MINUTE_MS),
			effectId: Effect.DEAD.id,
			health: 0
		});
		await underLock(() => endAlterationUnderLock(dead, {
			...notice([]), slot: ALTERATION_SLOTS.AFFECTION, cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(harness.row.health).toBe(0);
	});
});

describe("endAlterationUnderLock", () => {
	it("does not end an affection naturally before it is due", async () => {
		const player = playerWith(affected(Effect.HURT, -HOUR_MS, HOUR_MS));
		const response: CrowniclesPacket[] = [];

		const ended = await underLock(() => endAlterationUnderLock(player, {
			...notice(response),
			slot: ALTERATION_SLOTS.AFFECTION,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(ended).toBe(false);
		expect(harness.row.affectionId).toBe(Effect.HURT.id);
		expect(recoveries()).toBe(0);
		expect(response).toEqual([]);
	});

	it("empties the slot of a due affection, counts the recovery and tells it once", async () => {
		const player = playerWith(affected(Effect.HURT, -6 * HOUR_MS, -HOUR_MS));
		const response: CrowniclesPacket[] = [];
		const naturalEnd = {
			...notice(response),
			slot: ALTERATION_SLOTS.AFFECTION,
			cause: ALTERATION_END_CAUSES.NATURAL
		};

		const ended = await underLock(() => endAlterationUnderLock(player, naturalEnd));
		const endedAgain = await underLock(() => endAlterationUnderLock(player, naturalEnd));

		expect(ended).toBe(true);
		expect(endedAgain).toBe(false);
		expect(harness.row).toMatchObject({
			affectionId: Effect.NO_EFFECT.id,
			affectionStartDate: null,
			affectionEndDate: null,
			affectionEndPending: false,
			affectionLastsUntilTrigger: false
		});
		expect(recoveries()).toBe(1);
		expect(endPackets(response)).toEqual([
			expect.objectContaining({
				keycloakId: player.keycloakId,
				alterationId: Effect.HURT.id,
				cause: ALTERATION_END_CAUSES.NATURAL
			})
		]);
	});

	it("does not tell the end in the response of another player, but still counts it", async () => {
		const player = playerWith(affected(Effect.SICK, -HOUR_MS, HOUR_MS));
		const response: CrowniclesPacket[] = [];

		await underLock(() => cureAffectionUnderLock(player, ALTERATION_REMEDIES.GUILD_BONUS, {
			response,
			notify: false
		}));

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(recoveries()).toBe(1);
		expect(endPackets(response)).toEqual([]);
	});

	it("ends an activity whose time is over without skipping any time, and tells nothing for an occupation", async () => {
		const player = playerWith({
			effectId: Effect.OCCUPIED.id,
			effectDuration: 30,
			effectEndDate: new Date(NOW - MINUTE_MS)
		});
		const response: CrowniclesPacket[] = [];

		const ended = await underLock(() => endAlterationUnderLock(player, {
			...notice(response),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(ended).toBe(true);
		expect(TravelTime.clearActivity).toHaveBeenCalledOnce();
		expect(TravelTime.removeEffect).not.toHaveBeenCalled();
		expect(harness.row.effectId).toBe(Effect.NO_EFFECT.id);
		expect(recoveries()).toBe(1);
		expect(endPackets(response)).toEqual([]);
	});

	it("does not end an activity naturally before its end", async () => {
		const player = playerWith({
			effectId: Effect.OCCUPIED.id,
			effectDuration: 30,
			effectEndDate: new Date(NOW + MINUTE_MS)
		});

		const ended = await underLock(() => endAlterationUnderLock(player, {
			...notice([]),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(ended).toBe(false);
		expect(harness.row.effectId).toBe(Effect.OCCUPIED.id);
	});

	it("skips the remaining time of an activity ended by the tokens", async () => {
		const player = playerWith({
			effectId: Effect.WORKING.id,
			effectDuration: 75,
			effectEndDate: new Date(NOW + HOUR_MS)
		});

		await underLock(() => endAlterationUnderLock(player, {
			...notice([]),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.TOKENS,
			reason: NumberChangeReason.REPORT_TOKENS
		}));

		expect(TravelTime.removeEffect).toHaveBeenCalledWith(expect.any(Player), NumberChangeReason.REPORT_TOKENS);
		expect(harness.row.effectId).toBe(Effect.NO_EFFECT.id);
	});

	it("does not count an activity replaced by another one as a recovery", async () => {
		const player = playerWith({
			effectId: Effect.OCCUPIED.id,
			effectDuration: 30,
			effectEndDate: new Date(NOW + MINUTE_MS)
		});

		await underLock(() => endAlterationUnderLock(player, {
			...notice([]),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.REPLACED
		}));

		expect(recoveries()).toBe(0);
	});

	it("credits the hours slept at the natural end of the sleep, then cures the drunkenness", async () => {
		const player = playerWith({
			health: 10,
			effectId: Effect.SLEEPING.id,
			effectDuration: 180,
			effectEndDate: new Date(NOW - MINUTE_MS),
			...affected(Effect.DRUNK, -HOUR_MS, HOUR_MS)
		});
		const expectedHealth = Math.round(player.getMaxHealth() * AlterationConstants.SLEEP_HEALTH_RATIO_PER_HOUR * 3);
		const response: CrowniclesPacket[] = [];

		await underLock(() => endAlterationUnderLock(player, {
			...notice(response),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(harness.row.health).toBe(10 + expectedHealth);
		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(endPackets(response)).toEqual([
			expect.objectContaining({
				alterationId: Effect.SLEEPING.id,
				cause: ALTERATION_END_CAUSES.NATURAL,
				healthRecovered: expectedHealth
			}),
			expect.objectContaining({
				alterationId: Effect.DRUNK.id,
				cause: ALTERATION_END_CAUSES.SLEEP
			})
		]);
		expect(endPackets(response)[0].remainingAffectionId).toBeUndefined();
	});

	it("halves the health of the sleep of a sick player, and tells the sickness remains", async () => {
		const player = playerWith({
			health: 10,
			effectId: Effect.SLEEPING.id,
			effectDuration: 120,
			effectEndDate: new Date(NOW - MINUTE_MS),
			...affected(Effect.SICK, -HOUR_MS, HOUR_MS)
		});
		const nominal = Math.round(player.getMaxHealth() * AlterationConstants.SLEEP_HEALTH_RATIO_PER_HOUR * 2);
		const response: CrowniclesPacket[] = [];

		await underLock(() => endAlterationUnderLock(player, {
			...notice(response),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(endPackets(response)).toEqual([
			expect.objectContaining({
				alterationId: Effect.SLEEPING.id,
				healthRecovered: Math.round(nominal / 2),
				healthAffectionShare: {
					affectionId: Effect.SICK.id,
					nominal,
					affected: Math.round(nominal / 2)
				},
				remainingAffectionId: Effect.SICK.id
			})
		]);
	});
});

describe("cureAffectionUnderLock", () => {
	it("cures the affection with one of its remedies", async () => {
		const player = playerWith(affected(Effect.HURT, -HOUR_MS, HOUR_MS));
		const response: CrowniclesPacket[] = [];

		expect(await underLock(() => cureAffectionUnderLock(player, ALTERATION_REMEDIES.BED, notice(response)))).toBe(true);

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(endPackets(response)).toEqual([expect.objectContaining({ cause: ALTERATION_END_CAUSES.BED })]);
	});

	it("does not cure an affection with another remedy", async () => {
		const player = playerWith(affected(Effect.STARVING, -MINUTE_MS, HOUR_MS));

		expect(await underLock(() => cureAffectionUnderLock(player, ALTERATION_REMEDIES.BED, notice([])))).toBe(false);

		expect(harness.row.affectionId).toBe(Effect.STARVING.id);
		expect(recoveries()).toBe(0);
	});
});

describe("cureAffectionUnderLock: partial cures", () => {
	it("leaves the other part of a fusion with its remaining time, and tells what remains", async () => {
		const player = playerWith({
			...affected(Effect.FEVERISH, -HOUR_MS, 2 * HOUR_MS),
			affectionInheritedFrom: Effect.INJURED.id
		});
		const response: CrowniclesPacket[] = [];

		expect(await underLock(() => cureAffectionUnderLock(player, ALTERATION_REMEDIES.MEAL, notice(response)))).toBe(true);

		expect(harness.row).toMatchObject({
			affectionId: Effect.SICK.id,
			affectionStartDate: new Date(NOW - HOUR_MS),
			affectionEndDate: new Date(NOW + 2 * HOUR_MS),
			affectionInheritedFrom: null
		});
		expect(recoveries()).toBe(1);
		expect(endPackets(response)).toEqual([
			expect.objectContaining({
				alterationId: Effect.FEVERISH.id,
				cause: ALTERATION_END_CAUSES.MEAL,
				remainingAffectionId: Effect.SICK.id
			})
		]);
	});

	it("cures the whole fusion with a remedy of all its parts", async () => {
		const player = playerWith(affected(Effect.FEVERISH, -HOUR_MS, 2 * HOUR_MS));
		const response: CrowniclesPacket[] = [];

		await underLock(() => cureAffectionUnderLock(player, ALTERATION_REMEDIES.BED, notice(response)));

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(endPackets(response)[0].remainingAffectionId).toBeUndefined();
	});

	it("lets the part left lose its own health from now on, without the share of the time already elapsed", async () => {
		const player = playerWith({
			health: 40,
			...affected(Effect.FEVERISH, -HOUR_MS, HOUR_MS)
		});

		await underLock(() => cureAffectionUnderLock(player, COOKED_REMEDIES.HERBAL_TEA, notice([])));

		const totalLoss = Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.FREEZING);
		expect(harness.row).toMatchObject({
			affectionId: Effect.FREEZING.id,
			health: 40,
			affectionHealthLost: Math.floor(totalLoss / 2)
		});
		const response: CrowniclesPacket[] = [];
		await underLock(() => applySpreadHealthLossUnderLock(harness.caller(), response, new Date(NOW + HOUR_MS / 2)));
		expect(harness.row.health).toBe(40 - (Math.floor(totalLoss * 3 / 4) - Math.floor(totalLoss / 2)));
	});

	it("wakes a dead drunk character dizzy at the natural end of their sleep", async () => {
		const player = playerWith({
			health: 10,
			effectId: Effect.SLEEPING.id,
			effectDuration: AlterationConstants.DEAD_DRUNK_SLEEP_MINUTES,
			effectEndDate: new Date(NOW - MINUTE_MS),
			...affected(Effect.DEAD_DRUNK, -3 * HOUR_MS, Effect.CONFOUNDED.timeMinutes * MINUTE_MS)
		});
		const response: CrowniclesPacket[] = [];

		await underLock(() => endAlterationUnderLock(player, {
			...notice(response),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(harness.row.affectionId).toBe(Effect.CONFOUNDED.id);
		expect(harness.row.affectionEndDate).toEqual(new Date(NOW + Effect.CONFOUNDED.timeMinutes * MINUTE_MS));
		expect(endPackets(response).map(packet => [packet.alterationId, packet.cause, packet.remainingAffectionId])).toEqual([
			[Effect.SLEEPING.id, ALTERATION_END_CAUSES.NATURAL, Effect.CONFOUNDED.id],
			[Effect.DEAD_DRUNK.id, ALTERATION_END_CAUSES.SLEEP, Effect.CONFOUNDED.id]
		]);
	});
});

describe("health potion relief", () => {
	it.each([
		[Effect.HURT, 30, 30],
		[Effect.SICK, 100, 100],
		[Effect.INJURED, 270, 240],
		[Effect.FEVERISH, 1, 1],
		[Effect.INFECTED_WOUND, 10, 10],
		[Effect.WEAKENED, 20, 20]
	] as const)("shortens %s by its nominal HP without advancing travel or skipping the trigger", async (effect, power, minutesSaved) => {
		const player = playerWith({
			...affected(effect, -HOUR_MS, 4 * HOUR_MS, true),
			startTravelDate: new Date(NOW - HOUR_MS),
			affectionEndPending: true
		});
		const relief = await underLock(() => easeAffectionUnderLock(player, power, notice([])));
		const endTime = NOW + 4 * HOUR_MS - minutesSaved * MINUTE_MS;
		expect(relief).toEqual({ id: effect.id, endTime, minutesSaved, pendingTrigger: effect.minimumDurationTrigger });
		expect(harness.row).toMatchObject({
			affectionEndDate: new Date(endTime),
			affectionStartDate: new Date(NOW - HOUR_MS),
			startTravelDate: new Date(NOW - HOUR_MS),
			affectionEndPending: true,
			affectionLastsUntilTrigger: true
		});
		expect(recoveries()).toBe(0);
	});

	it.each([Effect.LOST, Effect.DRUNK, Effect.SCARED, Effect.STARVING, Effect.TIRED, Effect.FREEZING, Effect.SLOW])("does not shorten $id", async effect => {
		const player = playerWith(affected(effect, -HOUR_MS, HOUR_MS));
		expect(await underLock(() => easeAffectionUnderLock(player, 100, notice([])))).toBeUndefined();
		expect(player.save).not.toHaveBeenCalled();
	});

	it.each([-1, 0])("cannot bypass the last trigger once the timer has elapsed (%i ms)", async remaining => {
		const player = playerWith(affected(Effect.HURT, -HOUR_MS, remaining, true));
		expect(await underLock(() => easeAffectionUnderLock(player, 100, notice([])))).toBeUndefined();
		expect(player.save).not.toHaveBeenCalled();
	});

	it("can finish the last seconds, recovering and announcing the end only once", async () => {
		const player = playerWith({ ...affected(Effect.SICK, -HOUR_MS, 1000), affectionEndPending: true });
		const response: CrowniclesPacket[] = [];
		await underLock(() => easeAffectionUnderLock(player, 5, notice(response)));
		expect(harness.row).toMatchObject({ affectionId: Effect.NO_EFFECT.id, affectionEndDate: null, affectionEndPending: false });
		await underLock(() => endFinishedAlterationsUnderLock(harness.caller(), notice(response)));
		expect(endPackets(response)).toMatchObject([{ alterationId: Effect.SICK.id, cause: ALTERATION_END_CAUSES.NATURAL }]);
		expect(recoveries()).toBe(1);
	});

	it.each([0, 10])("does not charge skipped burn damage when the potion removes the whole timer after %i minutes", async elapsed => {
		const player = playerWith({ ...affected(Effect.BURNING, -elapsed * MINUTE_MS, 10 * MINUTE_MS), health: 40 });
		const due = elapsed ? Math.floor(Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING) / 2) : 0;
		await underLock(() => easeAffectionUnderLock(player, 100, notice([])));
		expect(harness.row).toMatchObject({ health: 40 - due, affectionId: Effect.NO_EFFECT.id });
	});

	it("does not accelerate burn damage during a partial reduction", async () => {
		const player = playerWith({ ...affected(Effect.BURNING, -10 * MINUTE_MS, 10 * MINUTE_MS), health: 40 });
		await underLock(() => applySpreadHealthLossUnderLock(player, [], new Date(NOW)));
		const health = player.getHealth();
		expect(await underLock(() => easeAffectionUnderLock(player, 7, notice([])))).toMatchObject({ minutesSaved: 7 });
		await underLock(() => applySpreadHealthLossUnderLock(harness.caller(), [], new Date(NOW)));
		expect(harness.row.health).toBe(health);
	});
});

describe("applySpreadHealthLossUnderLock", () => {
	it.each([true, false])("charges elapsed burn damage exactly once when cured (prior report: %s)", async priorReport => {
		const player = playerWith({
			...affected(Effect.BURNING, -15 * MINUTE_MS, 10 * MINUTE_MS),
			health: 40
		});
		const response: CrowniclesPacket[] = [];
		if (priorReport) {
			await underLock(() => applySpreadHealthLossUnderLock(player, response, new Date(NOW)));
		}
		await underLock(() => cureAffectionUnderLock(player, COOKED_REMEDIES.HEALING_BALM, notice(response)));
		const due = Math.floor(Math.round(player.getMaxHealth() * 0.1) * 0.6);
		expect(harness.row).toMatchObject({ health: 40 - due, affectionId: Effect.NO_EFFECT.id });
		expect(response.filter(packet => packet instanceof PlayerAffectionHealthLostPacket)).toMatchObject([{ healthLost: due }]);
	});

	it("loses the share of the total loss due by now", async () => {
		const player = playerWith({
			health: 40,
			...affected(Effect.BURNING, -10 * MINUTE_MS, 10 * MINUTE_MS)
		});
		const totalLoss = Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING);
		const response: CrowniclesPacket[] = [];

		await underLock(() => applySpreadHealthLossUnderLock(player, response, new Date(NOW)));

		const loss = Math.floor(totalLoss / 2);
		expect(harness.row.health).toBe(40 - loss);
		expect(harness.row.affectionHealthLost).toBe(loss);
		expect(response).toContainEqual(expect.objectContaining({
			constructor: PlayerAffectionHealthLostPacket,
			affectionId: Effect.BURNING.id,
			healthLost: loss
		}));
	});

	it("never brings the player below 1 health", async () => {
		const player = playerWith({
			health: 2,
			...affected(Effect.BURNING, -30 * MINUTE_MS, -5 * MINUTE_MS)
		});

		await underLock(() => applySpreadHealthLossUnderLock(player, [], new Date(NOW)));

		expect(harness.row.health).toBe(1);
	});

	it("loses nothing more once the share due is lost", async () => {
		const player = playerWith({
			health: 40,
			...affected(Effect.BURNING, -10 * MINUTE_MS, 10 * MINUTE_MS)
		});
		await underLock(() => applySpreadHealthLossUnderLock(player, [], new Date(NOW)));
		const response: CrowniclesPacket[] = [];

		await underLock(() => applySpreadHealthLossUnderLock(harness.caller(), response, new Date(NOW)));

		expect(response).toEqual([]);
	});

	it("loses half as much with a weapon of the opposite element equipped at the moment of the loss, and keeps the affection", async () => {
		const player = playerWith({
			health: 40,
			...affected(Effect.BURNING, -10 * MINUTE_MS, 10 * MINUTE_MS)
		});
		weaponEnchantment(ItemEnchantment.FROZEN_DAMAGE_1.id);
		const totalLoss = Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.BURNING * AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING);

		await underLock(() => applySpreadHealthLossUnderLock(player, [], new Date(NOW)));

		expect(harness.row.health).toBe(40 - Math.floor(totalLoss / 2));
		expect(harness.row.affectionId).toBe(Effect.BURNING.id);
	});

	it("softens the cold with a fire weapon, hypothermia included, and nothing with a weapon of another element", async () => {
		const player = playerWith({
			health: 40,
			...affected(Effect.HYPOTHERMIA, -10 * MINUTE_MS, 10 * MINUTE_MS)
		});
		weaponEnchantment(ItemEnchantment.BURNED_DAMAGE_1.id);
		const ratio = AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.HYPOTHERMIA;

		await underLock(() => applySpreadHealthLossUnderLock(player, [], new Date(NOW)));

		expect(harness.row.health).toBe(40 - Math.floor(Math.round(player.getMaxHealth() * ratio * AlterationConstants.ELEMENTAL_SPREAD_HEALTH_LOSS_SOFTENING) / 2));

		const frozen = playerWith({
			health: 40,
			...affected(Effect.HYPOTHERMIA, -10 * MINUTE_MS, 10 * MINUTE_MS)
		});
		weaponEnchantment(ItemEnchantment.FROZEN_DAMAGE_1.id);

		await underLock(() => applySpreadHealthLossUnderLock(frozen, [], new Date(NOW)));

		expect(harness.row.health).toBe(40 - Math.floor(Math.round(frozen.getMaxHealth() * ratio) / 2));
	});

	it("does nothing for an affection without spread health loss", async () => {
		const player = playerWith({
			health: 40,
			...affected(Effect.HURT, -10 * MINUTE_MS, 10 * MINUTE_MS)
		});
		const response: CrowniclesPacket[] = [];

		await underLock(() => applySpreadHealthLossUnderLock(player, response, new Date(NOW)));

		expect(harness.row.health).toBe(40);
		expect(response).toEqual([]);
	});
});

describe("minimum duration of an affection", () => {
	it("lasts until the end of the next event, then ends if its time is over", async () => {
		const player = playerWith(affected(Effect.HURT, -6 * HOUR_MS, -HOUR_MS, true));
		const response: CrowniclesPacket[] = [];

		await underLock(() => onEventEndedUnderLock(player, new Date(NOW - MINUTE_MS), notice(response)));

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(endPackets(response)).toEqual([expect.objectContaining({ cause: ALTERATION_END_CAUSES.NATURAL })]);
	});

	it("keeps lasting its time once the event ended", async () => {
		const player = playerWith(affected(Effect.HURT, -HOUR_MS, HOUR_MS, true));

		await underLock(() => onEventEndedUnderLock(player, new Date(NOW - MINUTE_MS), notice([])));

		expect(harness.row).toMatchObject({
			affectionId: Effect.HURT.id,
			affectionLastsUntilTrigger: false
		});
	});

	it("waits for the next event when the event itself gave the affection", async () => {
		const player = playerWith(affected(Effect.HURT, -HOUR_MS, -MINUTE_MS, true));

		await underLock(() => onEventEndedUnderLock(player, new Date(NOW - 2 * HOUR_MS), notice([])));

		expect(harness.row).toMatchObject({
			affectionId: Effect.HURT.id,
			affectionLastsUntilTrigger: true
		});
		expect(player.getAffection(new Date(NOW))).toBe(Effect.HURT);
	});

	it("keeps a random destination until the next destination choice, whatever the events", async () => {
		const player = playerWith(affected(Effect.LOST, -6 * HOUR_MS, -HOUR_MS, true));

		await underLock(() => onEventEndedUnderLock(player, new Date(NOW - MINUTE_MS), notice([])));
		expect(harness.row.affectionId).toBe(Effect.LOST.id);

		const response: CrowniclesPacket[] = [];
		await underLock(() => onDestinationChosenUnderLock(harness.caller(), notice(response)));

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(endPackets(response)).toHaveLength(1);
	});

	it("does not let a destination choice end an affection lived during the events", async () => {
		const player = playerWith(affected(Effect.HURT, -6 * HOUR_MS, -HOUR_MS, true));

		await underLock(() => onDestinationChosenUnderLock(player, notice([])));

		expect(harness.row.affectionLastsUntilTrigger).toBe(true);
	});
});

describe("endFinishedAlterationsUnderLock", () => {
	it("ends the activity and the affection whose time is over, after the last share of the spread health loss", async () => {
		const player = playerWith({
			health: 40,
			effectId: Effect.OCCUPIED.id,
			effectDuration: 10,
			effectEndDate: new Date(NOW - MINUTE_MS),
			...affected(Effect.STARVING, -2 * HOUR_MS, -HOUR_MS)
		});
		const totalLoss = Math.round(player.getMaxHealth() * AlterationConstants.SPREAD_HEALTH_LOSS_RATIOS.STARVING);
		const response: CrowniclesPacket[] = [];

		await underLock(() => endFinishedAlterationsUnderLock(player, notice(response)));

		expect(harness.row).toMatchObject({
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.NO_EFFECT.id,
			health: 40 - totalLoss
		});
		expect(recoveries()).toBe(2);
		expect(endPackets(response).map(packet => packet.alterationId)).toEqual([Effect.STARVING.id]);
	});

	it("leaves the alterations that still last", async () => {
		const player = playerWith({
			effectId: Effect.OCCUPIED.id,
			effectDuration: 10,
			effectEndDate: new Date(NOW + MINUTE_MS),
			...affected(Effect.HURT, -HOUR_MS, HOUR_MS)
		});

		await underLock(() => endFinishedAlterationsUnderLock(player, notice([])));

		expect(harness.row).toMatchObject({
			effectId: Effect.OCCUPIED.id,
			affectionId: Effect.HURT.id
		});
		expect(recoveries()).toBe(0);
	});
});

describe("logs of the ends of the alterations", () => {
	function loggedEnds(): unknown[] {
		return harness.logs.logAlterationEnd.mock.calls.map(call => call[1]);
	}

	it("logs a cure with the time the affection lasted and the time the cure saved", async () => {
		const player = playerWith(affected(Effect.HURT, -HOUR_MS, HOUR_MS));

		await underLock(() => cureAffectionUnderLock(player, ALTERATION_REMEDIES.BED, notice([])));

		expect(harness.logs.logAlterationEnd).toHaveBeenCalledWith(player.keycloakId, {
			alterationId: Effect.HURT.id,
			cause: ALTERATION_REMEDIES.BED,
			livedMinutes: 60,
			savedMinutes: 60
		});
	});

	it("logs the cooked remedy drunk and the part of the fusion it left", async () => {
		const player = playerWith(affected(Effect.FEVERISH, -HOUR_MS, 2 * HOUR_MS));

		await underLock(() => cureAffectionUnderLock(player, COOKED_REMEDIES.HERBAL_TEA, notice([])));

		expect(loggedEnds()).toEqual([{
			alterationId: Effect.FEVERISH.id,
			cause: COOKED_REMEDIES.HERBAL_TEA,
			followingAlterationId: Effect.FREEZING.id,
			livedMinutes: 60,
			savedMinutes: 120
		}]);
	});

	it("logs a natural end until the trigger of the affection, which saved no time", async () => {
		const player = playerWith(affected(Effect.HURT, -6 * HOUR_MS, -HOUR_MS));

		await underLock(() => endAlterationUnderLock(player, {
			...notice([]),
			slot: ALTERATION_SLOTS.AFFECTION,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(loggedEnds()).toEqual([{
			alterationId: Effect.HURT.id,
			cause: ALTERATION_END_CAUSES.NATURAL,
			livedMinutes: 360,
			savedMinutes: 0
		}]);
	});

	it("logs an activity for its duration at most, even when its end is noticed later", async () => {
		const player = playerWith({
			effectId: Effect.OCCUPIED.id,
			effectDuration: 30,
			effectEndDate: new Date(NOW - HOUR_MS)
		});

		await underLock(() => endAlterationUnderLock(player, {
			...notice([]),
			slot: ALTERATION_SLOTS.ACTIVITY,
			cause: ALTERATION_END_CAUSES.NATURAL
		}));

		expect(loggedEnds()).toEqual([{
			alterationId: Effect.OCCUPIED.id,
			cause: ALTERATION_END_CAUSES.NATURAL,
			livedMinutes: 30,
			savedMinutes: 0
		}]);
	});

	it("logs the affection a fusion replaced, with the fusion that follows it", async () => {
		const player = playerWith(affected(Effect.INJURED, -HOUR_MS, 400 * MINUTE_MS));

		await underLock(() => applyAffectionUnderLock(player, Effect.SICK, {
			date: new Date(NOW), reason: NumberChangeReason.BIG_EVENT
		}));

		expect(loggedEnds()).toEqual([{
			alterationId: Effect.INJURED.id,
			cause: ALTERATION_END_CAUSES.REPLACED,
			followingAlterationId: Effect.INFECTED_WOUND.id,
			livedMinutes: 60,
			savedMinutes: 400
		}]);
	});

	it("logs the tiredness a sleep took the place of", () => {
		const player = playerWith(affected(Effect.TIRED, -HOUR_MS, 2 * HOUR_MS));

		sleepOffTiredness(player, 60, new Date(NOW));

		expect(loggedEnds()).toEqual([{
			alterationId: Effect.TIRED.id,
			cause: ALTERATION_END_CAUSES.REPLACED,
			followingAlterationId: Effect.SLEEPING.id,
			livedMinutes: 60,
			savedMinutes: 120
		}]);
	});

	it("logs no end when the current affection absorbs the new one, nor for a player without affection", async () => {
		await underLock(() => applyAffectionUnderLock(playerWith(affected(Effect.HURT, -HOUR_MS, 4 * HOUR_MS)), Effect.SCARED, {
			date: new Date(NOW), reason: NumberChangeReason.SMALL_EVENT
		}));
		await underLock(() => applyAffectionUnderLock(playerWith(affected(Effect.NO_EFFECT, 0, 0)), Effect.HURT, {
			date: new Date(NOW), reason: NumberChangeReason.SMALL_EVENT
		}));

		expect(harness.logs.logAlterationEnd).not.toHaveBeenCalled();
	});
});
