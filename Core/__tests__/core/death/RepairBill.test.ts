import {
	afterEach, describe, expect, it, vi
} from "vitest";
import {
	getDeathRepairBill, getWornEquipmentRepairBill, rememberWornEquipmentBillUnderLock
} from "../../../src/core/death/RepairBill";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import { WeaponDataController } from "../../../src/data/Weapon";
import { ArmorDataController } from "../../../src/data/Armor";
import { ObjectItemDataController } from "../../../src/data/ObjectItem";
import { PotionDataController } from "../../../src/data/Potion";
import { getItemValue } from "../../../src/core/utils/ItemUtils";
import { ItemRarity } from "../../../../Lib/src/constants/ItemConstants";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import { getRepairPrice } from "../../../../Lib/src/utils/RespawnUtils";
import { RespawnConstants } from "../../../../Lib/src/constants/RespawnConstants";
import { asPlayer } from "../ModelStubs";

function itemOf<T>(controller: { getById(id: number): T | undefined; getAllIdsForRarity(rarity: ItemRarity): number[] }, rarity: ItemRarity): T {
	const item = controller.getById(controller.getAllIdsForRarity(rarity)[0]);
	if (!item) {
		throw new Error(`No item of rarity ${rarity}`);
	}
	return item;
}

const weapon = itemOf(WeaponDataController.instance, ItemRarity.EPIC);
const armor = itemOf(ArmorDataController.instance, ItemRarity.LEGENDARY);
const object = itemOf(ObjectItemDataController.instance, ItemRarity.RARE);
const potion = itemOf(PotionDataController.instance, ItemRarity.MYTHICAL);

function wearing(overrides: Partial<PlayerActiveObjects> = {}): PlayerActiveObjects {
	return {
		weapon: {
			item: weapon, itemLevel: 2, itemEnchantmentId: ItemEnchantment.PVE_ATTACK_2.id
		},
		armor: {
			item: armor, itemLevel: 0, itemEnchantmentId: null
		},
		potion: { item: potion },
		object: { item: object },
		...overrides
	};
}

function emptyHanded(): PlayerActiveObjects {
	return {
		weapon: {
			item: itemOf(WeaponDataController.instance, ItemRarity.BASIC), itemLevel: 0, itemEnchantmentId: null
		},
		armor: {
			item: itemOf(ArmorDataController.instance, ItemRarity.BASIC), itemLevel: 0, itemEnchantmentId: null
		},
		potion: { item: itemOf(PotionDataController.instance, ItemRarity.BASIC) },
		object: { item: itemOf(ObjectItemDataController.instance, ItemRarity.BASIC) }
	};
}

const wornBill = getRepairPrice({
	value: getItemValue(weapon), rarity: ItemRarity.EPIC, level: 2, enchantmentId: ItemEnchantment.PVE_ATTACK_2.id
}) + getItemValue(armor) + getItemValue(object);

afterEach(() => {
	vi.restoreAllMocks();
});

describe("getWornEquipmentRepairBill", () => {
	it("repairs the weapon, the armor and the object worn, with the upgrades and enchantments, never the potion", () => {
		expect(getWornEquipmentRepairBill(wearing())).toBe(wornBill);
	});

	it("repairs nothing in an empty slot", () => {
		expect(getWornEquipmentRepairBill(emptyHanded())).toBe(0);
	});
});

describe("repair bill of a death", () => {
	it("remembers the bill of the equipment worn during a big event", async () => {
		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue(wearing());
		const player = asPlayer({
			id: 1, repairBillMemory: 0, repairBillMemoryAge: 3
		});

		await rememberWornEquipmentBillUnderLock(player);

		expect(player).toMatchObject({
			repairBillMemory: wornBill, repairBillMemoryAge: 0
		});
	});

	it("still bills the equipment removed just before the report", async () => {
		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue(wearing());
		const player = asPlayer({
			id: 1, repairBillMemory: 0, repairBillMemoryAge: 0
		});
		await rememberWornEquipmentBillUnderLock(player);

		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue(emptyHanded());

		expect(await getDeathRepairBill(player)).toBe(wornBill);
	});

	it("only lowers the bill after the big events of the memory played with a cheaper equipment", async () => {
		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue(emptyHanded());
		const player = asPlayer({
			id: 1, repairBillMemory: wornBill, repairBillMemoryAge: 0
		});

		for (let bigEvent = 1; bigEvent < RespawnConstants.REPAIR_BILL_MEMORY_BIG_EVENTS; bigEvent++) {
			await rememberWornEquipmentBillUnderLock(player);
			expect(await getDeathRepairBill(player)).toBe(wornBill);
		}
		await rememberWornEquipmentBillUnderLock(player);

		expect(await getDeathRepairBill(player)).toBe(0);
	});

	it("bills the equipment worn at death when it costs more than the memory", async () => {
		vi.spyOn(InventorySlots, "getPlayerActiveObjects").mockResolvedValue(wearing());

		expect(await getDeathRepairBill(asPlayer({
			id: 1, repairBillMemory: 10, repairBillMemoryAge: 0
		}))).toBe(wornBill);
	});
});
