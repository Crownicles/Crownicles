import { QueryTypes } from "sequelize";
import { LogsFightsResults } from "../models/LogsFightsResults";
import { PVE_FIGHT_WINNER } from "../models/LogsPveFightsResults";
import { getModelSequelize } from "../../../../../../Lib/src/database/ModelUtils";
import { dateToLogs } from "../../../../../../Lib/src/utils/TimeUtils";

type CountRow = { count: number | string };

async function countRows(sql: string, replacements: Record<string, string | number>): Promise<number> {
	const rows = await getModelSequelize(LogsFightsResults).query<CountRow>(sql, {
		replacements,
		type: QueryTypes.SELECT
	});
	return Number(rows[0]?.count ?? 0);
}

/**
 * Reads of the logs telling how far a player went in the steps of the quests
 */
export abstract class LogsQuestRequests {
	/**
	 * Number of ranked fights the player started since a date, those against the king guards included, whatever their result
	 * @param keycloakId
	 * @param since
	 * @param onlyWithAffection - Only count the fights the player started with an affection
	 */
	static async countRankedFightsSince(keycloakId: string, since: Date, onlyWithAffection = false): Promise<number> {
		return await countRows(`
			SELECT (
				SELECT COUNT(*) FROM fights_results fight
				WHERE fight.fightInitiatorId = player.id
				  AND fight.friendly = FALSE
				  AND fight.date >= :since
				  ${onlyWithAffection ? "AND fight.fightInitiatorAffectionId IS NOT NULL" : ""}
			) + (
				SELECT COUNT(*) FROM king_guard_fights_results guardFight
				WHERE guardFight.playerId = player.id
				  AND guardFight.date >= :since
				  ${onlyWithAffection ? "AND guardFight.affectionId IS NOT NULL" : ""}
			) AS count
			FROM players player
			WHERE player.keycloakId = :keycloakId
		`, {
			keycloakId, since: dateToLogs(since)
		});
	}

	/**
	 * Number of different island bosses the player beat since a date. A draw counts as a victory, as for its rewards
	 */
	static async countDifferentBossesBeatenSince(keycloakId: string, since: Date): Promise<number> {
		return await countRows(`
			SELECT COUNT(DISTINCT pve.monsterId) AS count
			FROM pve_fights_results pve
			INNER JOIN players player ON player.id = pve.playerId
			WHERE player.keycloakId = :keycloakId
			  AND pve.winner <> :monsterVictory
			  AND pve.date >= :since
		`, {
			keycloakId, since: dateToLogs(since), monsterVictory: PVE_FIGHT_WINNER.MONSTER
		});
	}
}
