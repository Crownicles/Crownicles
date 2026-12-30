import {
	GDPRCsvFiles, streamToCSV
} from "../CSVUtils";
import { LogsPlayersAlterationEnds } from "../../../../core/database/logs/models/LogsPlayersAlterationEnds";

/**
 * Exports the ends of the alterations: why each one ended, how long it lasted and the time the end saved (file 106)
 */
export async function exportLogsAlterationEnds(logsPlayerId: number, csvFiles: GDPRCsvFiles): Promise<void> {
	const alterationEndsCsv = await streamToCSV(
		LogsPlayersAlterationEnds,
		{ playerId: logsPlayerId },
		end => ({
			alterationId: end.alterationId,
			cause: end.cause,
			followingAlterationId: end.followingAlterationId,
			livedMinutes: end.livedMinutes,
			savedMinutes: end.savedMinutes,
			date: end.date
		})
	);
	if (alterationEndsCsv) {
		csvFiles["logs/106_alteration_ends.csv"] = alterationEndsCsv;
	}
}
