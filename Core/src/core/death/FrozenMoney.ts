import { Player } from "../database/game/models/Player";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ErrorMoneyFrozenByDebtPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { MoneyFrozenByDebtError } from "./MoneyFrozenByDebtError";

/**
 * Refuse a spending to a player whose money is frozen by a debt at the notary, and tell them why
 * @param player
 * @param response
 * @returns true when the money is frozen: the caller must not spend it
 */
export function refuseSpendingWhileInDebt(player: Player, response: CrowniclesPacket[]): boolean {
	if (!player.isMoneyFrozen()) {
		return false;
	}
	response.push(makePacket(ErrorMoneyFrozenByDebtPacket, { debt: player.debt }));
	return true;
}

/**
 * Tell the player why a spending failed when a screen did not check the debt before: the safety net of
 * {@link Player.spendMoney} threw, and the transaction of the spending was rolled back
 * @param error
 * @param response
 * @returns true when the error was the frozen money and is now told to the player
 */
export function tellMoneyFrozenByDebt(error: unknown, response: CrowniclesPacket[]): boolean {
	if (!(error instanceof MoneyFrozenByDebtError)) {
		return false;
	}
	response.push(makePacket(ErrorMoneyFrozenByDebtPacket, { debt: error.debt }));
	return true;
}
