import { Player } from "../database/game/models/Player";
import { PlayerActiveObjects } from "../database/game/models/PlayerActiveObjects";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { getItemValue } from "../utils/ItemUtils";
import { GenericItem } from "../../data/GenericItem";
import { RepairableItem } from "../../../../Lib/src/types/RepairBill";
import { ItemRarity } from "../../../../Lib/src/constants/ItemConstants";
import {
	getRepairBill, rememberRepairBill
} from "../../../../Lib/src/utils/RespawnUtils";

type WornItem = {
	item: GenericItem;
	itemLevel?: number;
	itemEnchantmentId?: string | null;
};

function toRepairableItem(worn: WornItem): RepairableItem {
	return {
		value: getItemValue(worn.item),
		rarity: worn.item.rarity,
		level: worn.itemLevel ?? 0,
		enchantmentId: worn.itemEnchantmentId ?? null
	};
}

/**
 * Repair bill of the weapon, the armor and the object the player wears, potion and backup items excluded.
 * An empty slot holds the basic item, which is not repaired
 * @param activeObjects
 */
export function getWornEquipmentRepairBill(activeObjects: PlayerActiveObjects): number {
	const wornItems: WornItem[] = [
		activeObjects.weapon,
		activeObjects.armor,
		activeObjects.object
	];
	return getRepairBill(wornItems
		.filter(worn => worn.item.rarity !== ItemRarity.BASIC)
		.map(toRepairableItem));
}

/**
 * Remember the bill of the equipment worn during a big event, so that removing an equipment just before a report does
 * not lower the bill of a death. The player is blocked during the choice of the event: their equipment is the one they
 * started it with. The caller saves the player
 * @param player
 */
export async function rememberWornEquipmentBillUnderLock(player: Locked<Player>): Promise<void> {
	const memory = rememberRepairBill({
		bill: player.repairBillMemory,
		bigEventsSince: player.repairBillMemoryAge
	}, getWornEquipmentRepairBill(await InventorySlots.getPlayerActiveObjects(player.id)));
	player.repairBillMemory = memory.bill;
	player.repairBillMemoryAge = memory.bigEventsSince;
}

/**
 * Repair bill of a death: the equipment worn, or the highest bill remembered from the last big events
 * @param player
 */
export async function getDeathRepairBill(player: Player): Promise<number> {
	return Math.max(getWornEquipmentRepairBill(await InventorySlots.getPlayerActiveObjects(player.id)), player.repairBillMemory);
}
