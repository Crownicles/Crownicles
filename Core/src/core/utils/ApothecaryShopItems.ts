import {
	CommandShopBoughtTooMuchRemedies, ShopItem
} from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import { CookedRemedy } from "../../../../Lib/src/constants/AlterationConstants";
import {
	APOTHECARY_REMEDY_SHOP_ITEMS, getApothecaryRemedyPrice, getApothecaryWeeklyLimit
} from "../../../../Lib/src/utils/ApothecaryUtils";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	Player, Players
} from "../database/game/models/Player";
import { LogsReadRequests } from "../database/logs/LogsReadRequests";
import { CookingRecipeDataController } from "../../data/CookingRecipeData";
import { RemedyPotion } from "../../data/Potion";
import { getRemedyPotion } from "../alterations/CookedRemedies";
import { giveItemToPlayer } from "./ItemUtils";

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
	const bought = await LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek(keycloakId, Object.values(APOTHECARY_REMEDY_SHOP_ITEMS));
	return Math.max(0, weeklyLimit - bought);
}

/**
 * Level of the easiest recipe brewing the remedy: a harder recipe makes the remedy dearer
 */
function recipeLevelOf(potion: RemedyPotion): number {
	return Math.min(...CookingRecipeDataController.instance.getRecipesOfPotion(potion.id).map(recipe => recipe.level));
}

function getRemedyShopItem(remedy: CookedRemedy, player: Player): ShopItem {
	const potion = getRemedyPotion(remedy);
	return {
		id: APOTHECARY_REMEDY_SHOP_ITEMS[remedy],
		price: getApothecaryRemedyPrice(player.level, recipeLevelOf(potion)),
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
