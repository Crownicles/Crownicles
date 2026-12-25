import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { ShopCurrency } from "../../../../Lib/src/constants/ShopConstants";
import { CommandShopNotEnoughCurrency } from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import Player from "../database/game/models/Player";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { refuseSpendingWhileInDebt } from "../death/FrozenMoney";

export function canAfford(wallet: Player | PlayerMissionsInfo, price: number, currency: ShopCurrency, response: CrowniclesPacket[]): boolean {
	const spendsMoney = wallet instanceof Player && price > 0;
	if (spendsMoney && refuseSpendingWhileInDebt(wallet, response)) {
		return false;
	}
	const available = wallet instanceof Player ? wallet.money : wallet.gems;
	if (available < price) {
		response.push(makePacket(CommandShopNotEnoughCurrency, {
			missingCurrency: price - available, currency
		}));
		return false;
	}
	return true;
}

/** Purchases that did not already charge the price under their own lock. */
export async function chargePurchase(player: Player, currency: ShopCurrency, price: number, response: CrowniclesPacket[]): Promise<void> {
	if (currency === ShopCurrency.MONEY) {
		await player.spendMoney({
			amount: price, reason: NumberChangeReason.SHOP, response
		});
		await player.save();
		return;
	}

	// Missions may have changed the balance during delivery.
	const info = await PlayerMissionsInfos.getOfPlayer(player.id);
	await info.spendGems(price, response, NumberChangeReason.MISSION_SHOP);
	await info.save();
}
