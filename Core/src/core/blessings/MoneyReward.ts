import type { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import type { EditValueParameters } from "../database/game/EditValueParameters";
import type Player from "../database/game/models/Player";
import { BlessingManager } from "./BlessingManager";

export type MoneyReward = {
	money: number;
	moneyBlessingBonus?: number;
};

function moneyReward(base: number, money: number): MoneyReward {
	return {
		money,
		...base > 0 && money > base ? { moneyBlessingBonus: money - base } : {}
	};
}

/** For a price fixed in advance, credit the quoted money with ignoreBlessing. */
export function quoteMoneyReward(base: number): MoneyReward {
	return moneyReward(base, BlessingManager.getInstance().applyMoneyBlessing(base));
}

/** addMoney writes the credited amount back to its parameters. The blessing may expire during the await. */
export async function creditMoneyUnderLock(player: Locked<Player>, parameters: EditValueParameters): Promise<MoneyReward> {
	const base = parameters.amount;
	await player.addMoney(parameters);
	return moneyReward(base, parameters.amount);
}

type SmallEventMoney = {
	amount: number;
	moneyBlessingBonus?: number;
};

export async function creditSmallEventMoneyUnderLock(player: Locked<Player>, response: CrowniclesPacket[], amount: number): Promise<SmallEventMoney> {
	const {
		money, ...bonus
	} = await creditMoneyUnderLock(player, {
		amount, response, reason: NumberChangeReason.SMALL_EVENT
	});
	return {
		amount: money, ...bonus
	};
}
