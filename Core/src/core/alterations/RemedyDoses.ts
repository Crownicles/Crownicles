import { ItemCategory } from "../../../../Lib/src/constants/ItemConstants";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import type { Effect } from "../../../../Lib/src/types/Effect";
import type { RemedyPotion } from "../../data/Potion";
import {
	InventorySlot, InventorySlots
} from "../database/game/models/InventorySlot";
import type Player from "../database/game/models/Player";

export type HeldRemedy = {
	slot: number;
	secondSlot?: number;
	potion: RemedyPotion;
	expectedAffectionId?: string;
};

export async function takeDosesUnderLock(player: Locked<Player>, held: HeldRemedy, affection: Effect): Promise<boolean> {
	if (held.expectedAffectionId && affection.id !== held.expectedAffectionId) {
		return false;
	}
	if (held.secondSlot === undefined) {
		return await InventorySlots.removePotionIfHeld(player.id, held.slot, held.potion.id);
	}
	if (!affection.canFinishWithSecondDose(held.potion.remedy)) {
		return false;
	}
	return await takeBothDosesUnderLock(player, held.potion, [held.slot, held.secondSlot]);
}

async function takeBothDosesUnderLock(player: Locked<Player>, potion: RemedyPotion, slots: [number, number]): Promise<boolean> {
	// Lock both doses before removing either: the displayed offer may have gone stale.
	const heldSlots = await InventorySlot.findAll({
		where: {
			playerId: player.id, itemCategory: ItemCategory.POTION, itemId: potion.id, slot: slots
		},
		lock: true
	});
	if (heldSlots.length !== slots.length) {
		return false;
	}
	for (const slot of slots) {
		if (!await InventorySlots.removePotionIfHeld(player.id, slot, potion.id)) {
			throw new Error("A locked remedy slot changed during a two-dose treatment");
		}
	}
	return true;
}
