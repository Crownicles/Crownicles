import {
	GDPRCsvFiles, streamToCSV
} from "../CSVUtils";
import { LogsRespawns } from "../../../../core/database/logs/models/LogsRespawns";
import { LogsDebtRepayments } from "../../../../core/database/logs/models/LogsDebtRepayments";

/**
 * Exports the deaths: each /respawn with its repair bill, and each repayment of the debt at the notary (files 104-105)
 */
export async function exportLogsDeath(logsPlayerId: number, csvFiles: GDPRCsvFiles): Promise<void> {
	const respawnsCsv = await streamToCSV(
		LogsRespawns,
		{ playerId: logsPlayerId },
		respawn => ({
			lostScore: respawn.lostScore,
			repairBill: respawn.repairBill,
			paidMoney: respawn.paidMoney,
			debtAdded: respawn.debtAdded,
			debtErased: respawn.debtErased,
			debt: respawn.debt,
			date: respawn.date
		})
	);
	if (respawnsCsv) {
		csvFiles["logs/104_respawns.csv"] = respawnsCsv;
	}

	const debtRepaymentsCsv = await streamToCSV(
		LogsDebtRepayments,
		{ playerId: logsPlayerId },
		repayment => ({
			amount: repayment.amount,
			debt: repayment.debt,
			date: repayment.date
		})
	);
	if (debtRepaymentsCsv) {
		csvFiles["logs/105_debt_repayments.csv"] = debtRepaymentsCsv;
	}
}
