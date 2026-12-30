import { LogsRespawns } from "./models/LogsRespawns";
import { LogsDebtRepayments } from "./models/LogsDebtRepayments";
import { findOrCreateLogsPlayer } from "./LogsPlayerResolver";
import { getDateLogs } from "../../../../../Lib/src/utils/TimeUtils";

/**
 * What a /respawn cost the player: the score lost and the repair bill, paid with the money carried or as a debt
 */
export type RespawnLogParams = {
	lostScore: number;
	repairBill: number;
	paidMoney: number;
	debtAdded: number;
	debtErased: number;
	debt: number;
};

/**
 * Handles the logs of the death of the players: their respawns and the repayments of the debt they leave.
 * Extracted from LogsDatabase to reduce class size and improve cohesion.
 */
export class LogsDeathLogger {
	/**
	 * Log a /respawn of a player, with its repair bill and the debt it leaves
	 * @param keycloakId
	 * @param respawn
	 */
	async logRespawn(keycloakId: string, respawn: RespawnLogParams): Promise<void> {
		const player = await findOrCreateLogsPlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsRespawns.create({
			playerId: player.id,
			...respawn,
			date: getDateLogs()
		});
	}

	/**
	 * Log a repayment of the debt of a player at the notary
	 * @param keycloakId
	 * @param amount
	 * @param debt The debt left once repaid
	 */
	async logDebtRepayment(keycloakId: string, amount: number, debt: number): Promise<void> {
		const player = await findOrCreateLogsPlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsDebtRepayments.create({
			playerId: player.id,
			amount,
			debt,
			date: getDateLogs()
		});
	}
}
