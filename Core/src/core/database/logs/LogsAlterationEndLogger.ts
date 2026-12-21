import { LogsPlayersAlterationEnds } from "./models/LogsPlayersAlterationEnds";
import { LogsAlterations } from "./models/LogsAlterations";
import { findOrCreateLogsPlayer } from "./LogsPlayerResolver";
import { getDateLogs } from "../../../../../Lib/src/utils/TimeUtils";
import {
	ALTERATION_END_CAUSES, AlterationEndCause, COOKED_REMEDIES, CookedRemedy
} from "../../../../../Lib/src/constants/AlterationConstants";

/**
 * Why an alteration ended, as logged: the cooked remedy drunk takes the place of « a cooked remedy »
 */
export type LoggedAlterationEndCause = Exclude<AlterationEndCause, typeof ALTERATION_END_CAUSES.COOKED_REMEDY> | CookedRemedy;

/**
 * Number of each end cause in the logs. Append only: a logged number never changes meaning
 */
export const LOGGED_ALTERATION_END_CAUSES = {
	[ALTERATION_END_CAUSES.NATURAL]: 0,
	[ALTERATION_END_CAUSES.BED]: 1,
	[ALTERATION_END_CAUSES.MEAL]: 2,
	[ALTERATION_END_CAUSES.SLEEP]: 3,
	[ALTERATION_END_CAUSES.CITY_ARRIVAL]: 4,
	[ALTERATION_END_CAUSES.GUILD_BONUS]: 5,
	[ALTERATION_END_CAUSES.TOKENS]: 6,
	[ALTERATION_END_CAUSES.UNLOCK]: 7,
	[ALTERATION_END_CAUSES.FORCED_WAKE]: 8,
	[ALTERATION_END_CAUSES.SET_OFF]: 9,
	[ALTERATION_END_CAUSES.REPLACED]: 10,
	[ALTERATION_END_CAUSES.TEST]: 11,
	[COOKED_REMEDIES.HERBAL_TEA]: 12,
	[COOKED_REMEDIES.MOON_INFUSION]: 13,

	// 14–17 are reserved for the former broth, stew, poultice and ointment.
	[ALTERATION_END_CAUSES.DOCTOR]: 18,
	[COOKED_REMEDIES.HOT_SOUP]: 19,
	[COOKED_REMEDIES.HEALING_BALM]: 20
} as const satisfies Record<LoggedAlterationEndCause, number>;

/**
 * The end of an alteration of a player, as logged
 */
export type AlterationEndLog = {
	alterationId: string;
	cause: LoggedAlterationEndCause;

	// The alteration that follows it: the part a partial cure left, the affection that replaced it, or the sleep a tiredness ended in
	followingAlterationId?: string;

	// Minutes the alteration lasted, until its trigger for an affection
	livedMinutes: number;

	// Minutes left before its normal end when it ended, 0 when it ended after
	savedMinutes: number;
};

async function loggedAlterationId(alterationId: string): Promise<number> {
	const [alteration] = await LogsAlterations.findOrCreate({ where: { alteration: alterationId } });
	return alteration.id;
}

/**
 * Handles the logs of the ends of the alterations: how the players get rid of them.
 * Extracted from LogsDatabase to reduce class size and improve cohesion.
 */
export class LogsAlterationEndLogger {
	/**
	 * Log the end of an alteration of a player
	 * @param keycloakId
	 * @param end
	 */
	async logAlterationEnd(keycloakId: string, end: AlterationEndLog): Promise<void> {
		const player = await findOrCreateLogsPlayer(keycloakId);
		if (!player) {
			return;
		}
		await LogsPlayersAlterationEnds.create({
			playerId: player.id,
			alterationId: await loggedAlterationId(end.alterationId),
			cause: LOGGED_ALTERATION_END_CAUSES[end.cause],
			followingAlterationId: end.followingAlterationId ? await loggedAlterationId(end.followingAlterationId) : null,
			livedMinutes: end.livedMinutes,
			savedMinutes: end.savedMinutes,
			date: getDateLogs()
		});
	}
}
