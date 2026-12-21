import {
	CommandShopBoughtTooMuchRemedies, ShopItem
} from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	COOKED_REMEDIES, CookedRemedy
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	APOTHECARY_REMEDY_SHOP_ITEMS, getApothecaryRemedyPrice, getApothecaryWeeklyLimit
} from "../../../../Lib/src/utils/ApothecaryUtils";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	Player, Players
} from "../database/game/models/Player";
import { LogsReadRequests } from "../database/logs/LogsReadRequests";
import { getRemedyPotion } from "../alterations/CookedRemedies";
import { giveItemToPlayer } from "./ItemUtils";
import { ShopItemType } from "../../../../Lib/src/constants/LogsConstants";

// Purchases made before the consolidation still count towards this week's allowance.
const REMEDY_PURCHASES = [
	...Object.values(APOTHECARY_REMEDY_SHOP_ITEMS),
	ShopItemType.REMEDY_FIERY_BROTH,
	ShopItemType.REMEDY_STEW,
	ShopItemType.REMEDY_POULTICE,
	ShopItemType.REMEDY_CRYSTAL_OINTMENT
];

/**
 * Remedies the apothecary still sells the player this week: the weekly limit of the rank of the player, minus the
 * remedies already bought. Infinity for the renowned adventurers, who buy without limit
 * @param keycloakId
 * @param level
 */
export async function getRemainingApothecaryRemedies(keycloakId: string, level: number): Promise<number> {
	const weeklyLimit = getApothecaryWeeklyLimit(level);
	if (!Number.isFinite(weeklyLimit)) {
		return weeklyLimit;
	}
	const bought = await LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek(keycloakId, REMEDY_PURCHASES);
	return Math.max(0, weeklyLimit - bought);
}

// Merchant prices stay independent of the difficulty of cooking the remedy at home.
const PRICE_TIERS: Record<CookedRemedy, number> = {
	[COOKED_REMEDIES.HERBAL_TEA]: 1,
	[COOKED_REMEDIES.MOON_INFUSION]: 3,
	[COOKED_REMEDIES.HOT_SOUP]: 2,
	[COOKED_REMEDIES.HEALING_BALM]: 3
};

export function getHighestRemedyPrice(level: number): number {
	return getApothecaryRemedyPrice(level, Math.max(...Object.values(PRICE_TIERS)));
}

function getRemedyShopItem(remedy: CookedRemedy, player: Player): ShopItem {
	const potion = getRemedyPotion(remedy);
	return {
		id: APOTHECARY_REMEDY_SHOP_ITEMS[remedy],
		price: getApothecaryRemedyPrice(player.level, PRICE_TIERS[remedy]),
		amounts: [1],
		buyCallback: async (response, playerId, context): Promise<boolean> => {
			const buyer = await Players.getById(playerId);
			if (await getRemainingApothecaryRemedies(buyer.keycloakId, buyer.level) <= 0) {
				response.push(makePacket(CommandShopBoughtTooMuchRemedies, {}));
				return false;
			}
			await giveItemToPlayer(response, context, buyer, potion);
			return true;
		}
	};
}

/**
 * The remedies the apothecary sells the player, at the price of their level
 * @param player
 */
export function getApothecaryShopItems(player: Player): ShopItem[] {
	return (Object.keys(APOTHECARY_REMEDY_SHOP_ITEMS) as CookedRemedy[]).map(remedy => getRemedyShopItem(remedy, player));
}
