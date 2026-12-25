import { scheduleAfterCommit } from "../../../../../Lib/src/locks/scheduleAfterCommit";
import { CrowniclesLogger } from "../../../../../Lib/src/logs/CrowniclesLogger";
import { crowniclesInstance } from "../../../app";
import type { LogsDatabase } from "./LogsDatabase";

// Logs use a separate connection: only publish snapshots of committed game state.
export function logAfterCommit(write: (logs: LogsDatabase) => Promise<unknown>): void {
	const logs = crowniclesInstance?.logsDatabase;
	if (logs) {
		scheduleAfterCommit(async () => {
			await write(logs);
		}, error => CrowniclesLogger.errorWithObj("Failed to log a committed game action", error));
	}
}
