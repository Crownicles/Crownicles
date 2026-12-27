import { LogsPlayers } from "./models/LogsPlayers";

/**
 * The rows being looked for right now. The table has no unique key to stop two simultaneous requests from each creating the row of a
 * new player, as the app sends when it opens for the first time: they share the same search instead.
 */
const pendingSearches = new Map<string, Promise<LogsPlayers>>();

function searchLogsPlayer(keycloakId: string): Promise<LogsPlayers> {
	const search = LogsPlayers.findOrCreate({
		where: { keycloakId }
	}).then(([row]) => row)
		.finally(() => pendingSearches.delete(keycloakId));
	pendingSearches.set(keycloakId, search);
	return search;
}

/**
 * Find or create a player row in the logs database by keycloak ID.
 *
 * Centralises the lookup used by every logger so the
 * "empty keycloakId -> null" contract stays consistent.
 *
 * @returns The matching log player row, or `null` if `keycloakId` is empty.
 */
export async function findOrCreateLogsPlayer(keycloakId: string): Promise<LogsPlayers | null> {
	if (!keycloakId) {
		return null;
	}
	return await (pendingSearches.get(keycloakId) ?? searchLogsPlayer(keycloakId));
}
