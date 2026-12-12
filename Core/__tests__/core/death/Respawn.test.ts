import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
vi.mock("../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn()
}));

import {
	respawnPlayer, respawnUnderLock
} from "../../../src/core/death/Respawn";
import { withLockedPlayerAndMissions } from "../../../src/core/utils/withLockedPlayerAndMissions";
import Player from "../../../src/core/database/game/models/Player";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import { PlayerSmallEvents } from "../../../src/core/database/game/models/PlayerSmallEvent";
import { Maps } from "../../../src/core/maps/Maps";
import { TravelTime } from "../../../src/core/maps/TravelTime";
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
	CommandRespawnErrorAlreadyAlive, CommandRespawnPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { EditValueParameters } from "../../../src/core/database/game/EditValueParameters";

const weapon = WeaponDataController.instance.getById(WeaponDataController.instance.getAllIdsForRarity(ItemRarity.EPIC)[0]);
const weaponBill = weapon ? getItemValue(weapon) : 0;
const logRespawn = vi.fn().mockResolvedValue(undefined);

/**
 * Dead player whose value changes apply to its own fields, as the locked row would
 */
function deadPlayer(fields: Partial<Pick<Player, "level" | "score" | "money" | "debt" | "repairBillMemory" | "deathEffectId" | "deathEffectLostTime">> = {}): Player {
	const player = Object.assign(Object.create(Player.prototype) as Player, {
		id: 4,
		keycloakId: "ghost",
		class: 0,
		level: 10,
		score: 100_000,
		money: 0,
		debt: 0,
		repairBillMemory: 0,
		repairBillMemoryAge: 0,
		deathEffectId: null,
		deathEffectLostTime: 0,
		effectId: Effect.DEAD.id,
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
			level: 1, money: 1000, debt: 11000, repairBillMemory: 50000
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

		expect(TravelTime.applyEffect).toHaveBeenCalledWith(player, Effect.OCCUPIED, 90, expect.any(Date), NumberChangeReason.RESPAWN);
		expect(vi.mocked(Maps.startTravel).mock.invocationCallOrder[0])
			.toBeLessThan(vi.mocked(TravelTime.applyEffect).mock.invocationCallOrder[0]);
		expect(player.deathEffectId).toBeNull();
		expect(player.deathEffectLostTime).toBe(0);
		expect(respawnPacket(response).alteration).toEqual({
			effectId: Effect.OCCUPIED.id, duration: 90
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
});
