import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn()
}));

import {
	getFullRecoveryDate, getRespawnPreview, isFullyRecovered, respawnPlayer, respawnUnderLock
} from "../../../src/core/death/Respawn";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import Player from "../../../src/core/database/game/models/Player";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import { PlayerSmallEvents } from "../../../src/core/database/game/models/PlayerSmallEvent";
import { Maps } from "../../../src/core/maps/Maps";
import { TravelTime } from "../../../src/core/maps/TravelTime";
import * as AffectionSheet from "../../../src/core/alterations/AffectionSheet";
import {
	MapLink, MapLinkDataController
} from "../../../src/data/MapLink";
import { WeaponDataController } from "../../../src/data/Weapon";
import { setCrowniclesInstanceForTests } from "../../../src/app";
import { Crownicles } from "../../../src/core/bot/Crownicles";
import { getItemValue } from "../../../src/core/utils/ItemUtils";
import { Effect } from "../../../../Lib/src/types/Effect";
import { ItemRarity } from "../../../../Lib/src/constants/ItemConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	CommandRespawnErrorAlreadyAlive, CommandRespawnPacketRes, CommandRespawnWaitPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { EditValueParameters } from "../../../src/core/database/game/EditValueParameters";

const weapon = WeaponDataController.instance.getById(WeaponDataController.instance.getAllIdsForRarity(ItemRarity.EPIC)[0]);
const weaponBill = weapon ? getItemValue(weapon) : 0;
const logRespawn = vi.fn().mockResolvedValue(undefined);

const HOUR_MS = 3_600_000;

/**
 * Dead player whose value changes apply to its own fields, as the locked row would
 * @param fields
 * @param timeDown - Time since the death: the knock out started then
 */
function deadPlayer(fields: Partial<Pick<Player, "level" | "score" | "money" | "debt" | "recentRepairBills" | "deathEffectId" | "deathEffectLostTime">> = {}, timeDown = 0): Player {
	const player = Object.assign(Object.create(Player.prototype) as Player, {
		id: 4,
		keycloakId: "ghost",
		class: 0,
		level: 10,
		score: 100_000,
		money: 0,
		debt: 0,
		recentRepairBills: "",
		deathEffectId: null,
		deathEffectLostTime: 0,
		effectId: Effect.DEAD.id,
		effectDuration: Effect.DEAD.timeMinutes,
		effectEndDate: new Date(Date.now() - timeDown + Effect.DEAD.timeMinutes * 60_000),
		convalescenceNotified: false,
		rage: 12,
		...fields,
		addHealth: vi.fn((parameters: EditValueParameters) => {
			player.setHealthNoCheck(player.getHealthValue() + parameters.amount);
			return Promise.resolve();
		}),
		addScore: vi.fn((parameters: EditValueParameters) => {
			player.score += parameters.amount;
			return Promise.resolve(player);
		}),
		addMoney: vi.fn((parameters: EditValueParameters) => {
			player.money += parameters.amount;
			return Promise.resolve(player);
		}),
		setRage: vi.fn((rage: number) => {
			player.rage = rage;
			return Promise.resolve();
		}),
		save: vi.fn().mockResolvedValue(undefined),
		getPreviousMapId: (): number | null => 1,
		getDestinationId: (): number | null => 2
	});
	player.setHealthNoCheck(0);
	return player;
}

function wearingWeapon(): PlayerActiveObjects {
	return {
		weapon: {
			item: weapon, itemLevel: 0, itemEnchantmentId: null
		},
		armor: { item: { rarity: ItemRarity.BASIC } },
		potion: { item: { rarity: ItemRarity.BASIC } },
		object: { item: { rarity: ItemRarity.BASIC } }
	} as PlayerActiveObjects;
}

async function respawn(player: Player): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await respawnUnderLock(player, response);
	return response;
}

function respawnPacket(response: CrowniclesPacket[]): CommandRespawnPacketRes {
	const packet = response.find(candidate => candidate instanceof CommandRespawnPacketRes);
	if (!packet) {
		throw new Error("No respawn packet");
	}
	return packet as CommandRespawnPacketRes;
}

beforeEach(() => {
	setCrowniclesInstanceForTests({ logsDatabase: { logRespawn } } as unknown as Crownicles);
	vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue(wearingWeapon());
	vi.spyOn(Maps, "stopTravel").mockResolvedValue(undefined);
	vi.spyOn(Maps, "startTravel").mockResolvedValue(undefined);
	vi.spyOn(MapLinkDataController.instance, "getLinkByLocations").mockReturnValue({ id: 7 } as MapLink);
	vi.spyOn(TravelTime, "removeEffect").mockImplementation(player => {
		player.effectId = Effect.NO_EFFECT.id;
		return Promise.resolve();
	});
	vi.spyOn(TravelTime, "applyEffect").mockResolvedValue(undefined);
	vi.spyOn(PlayerSmallEvents, "removeSmallEventsOfPlayer").mockResolvedValue(undefined);
});

afterEach(() => {
	vi.useRealTimers();
	setCrowniclesInstanceForTests(null);
	logRespawn.mockClear();
	vi.restoreAllMocks();
});

describe("respawnUnderLock", () => {
	it("refuses a player who is alive, without billing anything", async () => {
		const player = deadPlayer({ money: 5000 });
		player.effectId = Effect.NO_EFFECT.id;

		const response = await respawn(player);

		expect(response).toEqual([expect.any(CommandRespawnErrorAlreadyAlive)]);
		expect(player.money).toBe(5000);
		expect(player.addScore).not.toHaveBeenCalled();
	});

	it("gives back only a share of the health and restarts the trip", async () => {
		const player = deadPlayer();

		const response = await respawn(player);

		const maxHealth = player.getMaxHealth();
		expect(player.getHealthValue()).toBe(Math.ceil(maxHealth * 0.3));
		expect(respawnPacket(response)).toMatchObject({
			health: Math.ceil(maxHealth * 0.3), maxHealth
		});
		expect(Maps.startTravel).toHaveBeenCalledWith(player, { id: 7 }, expect.any(Number));
		expect(PlayerSmallEvents.removeSmallEventsOfPlayer).toHaveBeenCalledWith(4);
		expect(player.rage).toBe(0);
	});

	it("takes the score loss of the level, never more than a tenth of the score", async () => {
		const rich = deadPlayer({
			level: 10, score: 1_000_000
		});
		const poor = deadPlayer({
			level: 10, score: 4000
		});

		expect(respawnPacket(await respawn(rich)).lostScore).toBe(1650);
		expect(rich.addScore).toHaveBeenCalledWith(expect.objectContaining({
			amount: -1650, reason: NumberChangeReason.RESPAWN
		}));
		expect(respawnPacket(await respawn(poor)).lostScore).toBe(400);
	});

	it("pays the repair bill with the money carried", async () => {
		const player = deadPlayer({ money: weaponBill + 100 });

		const response = await respawn(player);

		expect(player.money).toBe(100);
		expect(player.debt).toBe(0);
		expect(player.addMoney).toHaveBeenCalledWith(expect.objectContaining({
			amount: -weaponBill, reason: NumberChangeReason.REPAIR_BILL, ignoreBlessing: true
		}));
		expect(respawnPacket(response)).toMatchObject({
			repairBill: weaponBill, paidMoney: weaponBill, debtAdded: 0, debtErased: 0, debt: 0
		});
	});

	it("turns the missing money into a debt, the bill of the memory included, and erases what exceeds the cap", async () => {
		const player = deadPlayer({
			level: 1, money: 1000, debt: 11000, recentRepairBills: "50000"
		});

		const response = await respawn(player);

		expect(player.money).toBe(0);
		expect(player.debt).toBe(12004);
		expect(respawnPacket(response)).toMatchObject({
			repairBill: 50000, paidMoney: 1000, debtAdded: 1004, debtErased: 47996, debt: 12004
		});
		expect(logRespawn).toHaveBeenCalledWith("ghost", {
			lostScore: 975, repairBill: 50000, paidMoney: 1000, debtAdded: 1004, debtErased: 47996, debt: 12004
		});
	});

	it("gives back the alteration of the lethal outcome after the trip restarted, and forgets it", async () => {
		const player = deadPlayer({
			deathEffectId: Effect.OCCUPIED.id, deathEffectLostTime: 90
		});

		const response = await respawn(player);

		expect(TravelTime.applyEffect).toHaveBeenCalledWith(player, Effect.OCCUPIED, 90, { reason: NumberChangeReason.RESPAWN, response: expect.any(Array) });
		expect(vi.mocked(Maps.startTravel).mock.invocationCallOrder[0])
			.toBeLessThan(vi.mocked(TravelTime.applyEffect).mock.invocationCallOrder[0]);
		expect(player.deathEffectId).toBeNull();
		expect(player.deathEffectLostTime).toBe(0);
		expect(respawnPacket(response).alteration).toEqual({
			effectId: Effect.OCCUPIED.id, duration: 90
		});
	});

	it("freezes the affection of the player while they are down", async () => {
		const timeDown = 14 * HOUR_MS;
		const now = Date.now();
		vi.useFakeTimers({
			now, toFake: ["Date"]
		});
		const player = Object.assign(deadPlayer({}, timeDown), {
			affectionId: Effect.FAMISHED.id,
			affectionStartDate: new Date(now - timeDown - HOUR_MS),
			affectionEndDate: new Date(now - timeDown + 5 * HOUR_MS),
			affectionLastsUntilTrigger: false,
			rationEatenAt: new Date(now - timeDown - 2 * HOUR_MS)
		});
		expect((await getRespawnPreview(player, new Date())).alterationId).toBe(Effect.FAMISHED.id);
		expect(AffectionSheet.buildCurrentAffectionData(player)).toEqual({
			id: Effect.FAMISHED.id, timeLeft: 5 * HOUR_MS
		});

		const response = await respawn(player);

		expect(player.affectionStartDate).toEqual(new Date(now - HOUR_MS));
		expect(player.affectionEndDate).toEqual(new Date(now + 5 * HOUR_MS));
		expect(player.rationEatenAt).toEqual(new Date(now - 2 * HOUR_MS));
		expect(respawnPacket(response).alteration).toEqual({
			effectId: Effect.FAMISHED.id, duration: 300
		});
	});

	it("leaves an affection waiting for its trigger waiting for it", async () => {
		const player = Object.assign(deadPlayer({}, HOUR_MS), {
			affectionId: Effect.SCARED.id,
			affectionStartDate: new Date(Date.now() - 3 * HOUR_MS),
			affectionEndDate: new Date(Date.now() - 2 * HOUR_MS),
			affectionLastsUntilTrigger: true
		});

		await respawn(player);

		expect(player.getAffection()).toBe(Effect.SCARED);
		expect(player.affectionRemainingTime()).toBe(0);
	});

	it("tells the affection the player really has when the one given back merged with the one kept through the death", async () => {
		vi.spyOn(AffectionSheet, "tellFallenAffection").mockResolvedValue(undefined);
		const player = deadPlayer({ deathEffectId: Effect.HURT.id });
		vi.mocked(TravelTime.applyEffect).mockImplementation(target => {
			target.affectionId = Effect.INJURED.id;
			target.affectionEndDate = new Date(Date.now() + 10 * HOUR_MS);
			return Promise.resolve();
		});

		expect(respawnPacket(await respawn(player)).alteration).toEqual({
			effectId: Effect.INJURED.id, duration: 600
		});
	});

	it("gives back health up to the share only, never taking any, without progressing the health missions", async () => {
		const hurt = deadPlayer();
		hurt.setHealthNoCheck(5);
		const healthy = deadPlayer();
		healthy.setHealthNoCheck(hurt.getMaxHealth());

		await respawn(hurt);
		await respawn(healthy);

		expect(hurt.getHealthValue()).toBe(Math.ceil(hurt.getMaxHealth() * 0.3));
		expect(hurt.addHealth).toHaveBeenCalledWith(expect.objectContaining({
			missionHealthParameter: {
				shouldPokeMission: false, overHealCountsForMission: false
			}
		}));
		expect(healthy.getHealthValue()).toBe(healthy.getMaxHealth());
	});

	it("takes no money from a player who carries none", async () => {
		const player = deadPlayer({ money: 0 });

		await respawn(player);

		expect(player.addMoney).not.toHaveBeenCalled();
		expect(player.debt).toBe(weaponBill);
	});

	it("fails without a trip to start again, before the trip is touched", async () => {
		vi.mocked(MapLinkDataController.instance.getLinkByLocations).mockReturnValue(undefined);
		await expect(respawn(deadPlayer())).rejects.toThrow("Failed to find map link for respawn");

		for (const lostMap of ["getPreviousMapId", "getDestinationId"] as const) {
			const player = deadPlayer();
			player[lostMap] = (): number | null => null;
			await expect(respawn(player)).rejects.toThrow("Failed to find map link for respawn");
		}
		expect(Maps.startTravel).not.toHaveBeenCalled();
	});

	it("respawns the locked row of the player", async () => {
		const locked = deadPlayer();
		vi.mocked(withLockedPlayerAndMissions).mockImplementation((_id, body) => body(locked));
		const response: CrowniclesPacket[] = [];

		await respawnPlayer(deadPlayer(), response);

		expect(withLockedPlayerAndMissions).toHaveBeenCalledWith(4, expect.any(Function));
		expect(locked.isDead()).toBe(false);
		expect(respawnPacket(response).lostScore).toBe(1650);
	});

	it("gives back no alteration when the lethal outcome had none", async () => {
		const response = await respawn(deadPlayer());

		expect(TravelTime.applyEffect).not.toHaveBeenCalled();
		expect(respawnPacket(response).alteration).toBeUndefined();
	});

	it("gives back more health to a player who rested while down, at the pace of the sleep, and tells the part of the rest", async () => {
		const player = deadPlayer({}, 4 * HOUR_MS);
		const maxHealth = player.getMaxHealth();

		const packet = respawnPacket(await respawn(player));

		expect(player.getHealthValue()).toBe(Math.ceil(maxHealth * 0.5));
		expect(packet.health).toBe(Math.ceil(maxHealth * 0.5));
		expect(packet.restedHealth).toBe(Math.ceil(maxHealth * 0.5) - Math.ceil(maxHealth * 0.3));
		expect(player.convalescenceNotified).toBe(true);
	});

	it("gives back the whole health, and no more, after a long rest", async () => {
		const player = deadPlayer({}, 30 * HOUR_MS);

		await respawn(player);

		expect(player.getHealthValue()).toBe(player.getMaxHealth());
	});
});

describe("convalescence", () => {
	it("quotes the debit and the total debt including an earlier debt and the lethal alteration", async () => {
		const player = deadPlayer({ money: 30, debt: 200, deathEffectId: Effect.SICK.id });
		const preview = await getRespawnPreview(player, new Date());
		expect(preview).toMatchObject({
			paidMoney: 30, debtAdded: weaponBill - 30, debt: weaponBill + 170, alterationId: Effect.SICK.id
		});
	});

	it("does not charge a different amount if the wallet changed before confirmation", async () => {
		const player = deadPlayer({ money: 0 });
		const preview = await getRespawnPreview(player, new Date());
		player.money = 10;
		const response: CrowniclesPacket[] = [];
		await respawnUnderLock(player, response, preview);
		expect(response[0]).toBeInstanceOf(CommandRespawnWaitPacketRes);
		expect(response[0]).toMatchObject({ quoteChanged: true });
		expect(player.isDead()).toBe(true);
		expect(player.addMoney).not.toHaveBeenCalled();
		expect(player.addScore).not.toHaveBeenCalled();
	});

	it("is over once the rest made up the whole health, never for a player alive", () => {
		const recovering = deadPlayer({}, 13 * HOUR_MS);
		const recovered = deadPlayer({}, 14 * HOUR_MS);
		const alive = Object.assign(deadPlayer({}, 20 * HOUR_MS), { effectId: Effect.NO_EFFECT.id });

		// Taken after the players so that they have been down for at least the time asked
		const now = new Date();

		expect(isFullyRecovered(recovering, now)).toBe(false);
		expect(isFullyRecovered(recovered, now)).toBe(true);
		expect(isFullyRecovered(alive, now)).toBe(false);
		expect(getFullRecoveryDate(deadPlayer({}, 4 * HOUR_MS))?.valueOf()).toBeCloseTo(now.valueOf() + 10 * HOUR_MS, -3);
	});

	it("previews what coming back now gives back and costs, without changing anything", async () => {
		const player = deadPlayer({ money: 0 }, 4 * HOUR_MS);

		const preview = await getRespawnPreview(player, new Date());

		expect(preview).toMatchObject({
			health: Math.ceil(player.getMaxHealth() * 0.5),
			maxHealth: player.getMaxHealth(),
			lostScore: 1650,
			repairBill: weaponBill,
			debtAdded: weaponBill
		});
		expect(player.isDead()).toBe(true);
		expect(player.save).not.toHaveBeenCalled();
	});
});
