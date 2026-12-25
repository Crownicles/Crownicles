import {
	QueryInterface, QueryTypes
} from "sequelize";

const TABLE = "players_teleportations";
const LEGACY_TABLE = "players_teleportations_legacy";
const CONVERTED_TABLE = "players_teleportations_converted";

/**
 * The game map links whose id never designated another trip between the creation of the teleportation logs (April 2025)
 * and this migration, as "id:start map>end map". Every other id has been given to another trip or is unknown, so the
 * teleportations using it cannot be converted. This is a snapshot: it must not follow the later changes of the game data.
 */
const STABLE_GAME_MAP_LINKS = `
	1:1>26 2:26>1 6:2>3 7:3>2 8:3>4 9:3>9 10:9>3 11:9>10
	12:9>11 13:11>9 14:11>12 15:12>11 16:12>13 17:12>14 18:12>15 19:13>12
	20:13>25 21:25>13 22:25>14 23:25>24 24:24>25 25:24>23 26:24>22 27:23>24
	31:22>24 32:22>14 33:22>18 34:21>19 36:19>21 37:19>18 38:19>7 39:8>15
	41:18>19 42:18>22 45:17>7 46:17>27 48:16>15 49:16>14 50:15>16 51:15>27
	52:15>12 53:15>8 54:14>16 55:14>12 56:14>22 57:14>25 58:27>15 59:27>17
	61:7>8 62:7>17 63:7>19 66:6>5 67:5>6 68:5>4 69:4>3 70:4>5
	71:10>9 74:8>7 75:28>29 79:29>10 80:29>17 81:29>23 83:32>28 84:32>29
	85:26>34 86:34>26 87:6>35 88:35>6 89:36>10 90:10>36 91:23>37 92:37>23
	93:17>38 94:38>17 108:38>27 109:35>5 110:35>34 111:37>24 112:6>41 113:41>6
	114:7>42 115:42>7 116:41>42 117:42>41 1000:33>1000 1001:1000>1001 1002:1001>1002 1003:1001>1003
	1004:1002>1004 1005:1003>1004 1006:1004>1005 1007:1001>1999 1008:1002>1999 1009:1003>1999 1010:1004>1999 1011:1005>1999
	1100:33>1100 1101:1100>1101 1104:1103>1104 1996:1999>19 1997:1999>14 1998:1999>25 1999:1999>1 22222:22222>22222
`.trim()
	.split(/\s+/)
	.map(link => {
		const [
			id,
			start,
			end
		] = link.split(/[:>]/).map(Number);
		return {
			id, start, end
		};
	});

const STABLE_GAME_MAP_LINK_IDS = STABLE_GAME_MAP_LINKS.map(link => link.id);

const BOTH_IDS_ARE_STABLE = "originMapLinkId IN (:ids) AND newMapLinkId IN (:ids)";

/**
 * Find or create the logs map link going from a map to another one, and get its id
 */
async function findOrCreateLogsMapLinkId(context: QueryInterface, start: number, end: number): Promise<number> {
	const replacements = {
		start, end
	};
	const select = (): Promise<{ id: number }[]> => context.sequelize.query<{ id: number }>(
		"SELECT id FROM map_links WHERE `start` = :start AND `end` = :end LIMIT 1",
		{
			type: QueryTypes.SELECT, replacements
		}
	);

	let logsMapLinks = await select();
	if (logsMapLinks.length === 0) {
		await context.sequelize.query("INSERT INTO map_links (`start`, `end`) VALUES (:start, :end)", { replacements });
		logsMapLinks = await select();
	}
	return logsMapLinks[0].id;
}

/**
 * Get the logs map link id of every stable game map link used by the teleportation logs
 */
async function getGameToLogsMapLinkIds(context: QueryInterface): Promise<Map<number, number>> {
	const usedRows = await context.sequelize.query<{ id: number }>(
		`SELECT originMapLinkId AS id FROM ${TABLE} UNION SELECT newMapLinkId AS id FROM ${TABLE}`,
		{ type: QueryTypes.SELECT }
	);
	const usedIds = new Set(usedRows.map(row => row.id));

	const gameToLogsMapLinkIds = new Map<number, number>();
	for (const {
		id: gameId, start, end
	} of STABLE_GAME_MAP_LINKS) {
		if (usedIds.has(gameId)) {
			gameToLogsMapLinkIds.set(gameId, await findOrCreateLogsMapLinkId(context, start, end));
		}
	}
	return gameToLogsMapLinkIds;
}

/**
 * Build the SQL expression converting a column from the game map link ids to the logs map link ids
 */
function buildConversionCase(column: string, gameToLogsMapLinkIds: Map<number, number>): string {
	const whenClauses = [...gameToLogsMapLinkIds.entries()]
		.map(([gameId, logsId]) => `WHEN ${Number(gameId)} THEN ${Number(logsId)}`)
		.join(" ");
	return `CASE ${column} ${whenClauses} END`;
}

/**
 * Put the convertible teleportations, with the logs map link ids, in place of the original table, which becomes the
 * legacy one. The swap is atomic: until then, the original table is left untouched.
 */
async function swapWithConvertedTable(context: QueryInterface): Promise<void> {
	await context.sequelize.query(`CREATE TABLE IF NOT EXISTS ${CONVERTED_TABLE} LIKE ${TABLE}`);
	await context.sequelize.query(`TRUNCATE TABLE ${CONVERTED_TABLE}`);

	const gameToLogsMapLinkIds = await getGameToLogsMapLinkIds(context);
	if (gameToLogsMapLinkIds.size > 0) {
		await context.sequelize.query(
			`INSERT INTO ${CONVERTED_TABLE} (playerId, originMapLinkId, newMapLinkId, date)
				SELECT playerId,
					${buildConversionCase("originMapLinkId", gameToLogsMapLinkIds)},
					${buildConversionCase("newMapLinkId", gameToLogsMapLinkIds)},
					date
				FROM ${TABLE}
				WHERE ${BOTH_IDS_ARE_STABLE}`,
			{ replacements: { ids: STABLE_GAME_MAP_LINK_IDS } }
		);
	}

	await context.sequelize.query(`RENAME TABLE ${TABLE} TO ${LEGACY_TABLE}, ${CONVERTED_TABLE} TO ${TABLE}`);
}

/**
 * Convert the map link ids stored in the teleportation logs from the game ids to the logs ids.
 * The teleportations whose game ids are ambiguous stay, with those game ids, in a legacy table.
 * Running it again is safe: the existence of the legacy table tells the conversion is already done.
 */
export async function up({ context }: { context: QueryInterface }): Promise<void> {
	if (!await context.tableExists(LEGACY_TABLE)) {
		await swapWithConvertedTable(context);
	}

	// Only keep in the legacy table what has not been converted
	await context.sequelize.query(
		`DELETE FROM ${LEGACY_TABLE} WHERE ${BOTH_IDS_ARE_STABLE}`,
		{ replacements: { ids: STABLE_GAME_MAP_LINK_IDS } }
	);
}

/**
 * Nothing to revert: the legacy table is kept, and running the migration again does not convert twice
 */
export async function down(): Promise<void> {
	// Nothing to do
}
