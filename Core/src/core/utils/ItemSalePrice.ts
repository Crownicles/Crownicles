import type { InventorySlot } from "../database/game/models/InventorySlot";
import type { ReactionCollectorSellItemReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorSell";
import { ItemCategory } from "../../../../Lib/src/constants/ItemConstants";
import { quoteMoneyReward } from "../blessings/MoneyReward";
import { getItemValue } from "./ItemUtils";

/**
 * Get the money the player receives when selling the item of the given slot, money blessing included
 * @param slot
 */
export function getSellPrice(slot: InventorySlot): Pick<ReactionCollectorSellItemReaction, "price" | "moneyBlessingBonus"> {
	const item = slot.getItem();
	if (slot.itemCategory === ItemCategory.POTION || !item) {
		return { price: 0 };
	}
	const {
		money, ...bonus
	} = quoteMoneyReward(getItemValue(item));
	return {
		price: money, ...bonus
	};
}
