import Player from "../../database/game/models/Player";
import { KingGuardStates } from "../../database/game/models/KingGuardState";
import { LogsKingGuardFightsRequests } from "../../database/logs/requests/LogsKingGuardFightsRequests";
import {
	KingGuardData, KingGuardDataController
} from "../../../data/KingGuard";
import { getKingGuardClassMatchup } from "../../../data/KingGuardClassMatchups";
import { FightConstants } from "../../../../../Lib/src/constants/FightConstants";
import { RandomUtils } from "../../../../../Lib/src/utils/RandomUtils";

/**
 * Give their initial rating to the guards of the library missing from the king_guards table, when the bot starts
 */
export async function insertMissingKingGuards(): Promise<void> {
	await KingGuardStates.insertMissing(KingGuardDataController.instance.getAll());
}

/**
 * Choose the guard a player fights, pure Elo whatever their levels: one of the guards whose strength for this player is the closest
 * to its rating minus the advantage left to the players, drawn at random so that nobody can aim at a given guard, leaving out the last guards the player fought.
 * The strength of a guard for a player is its rating, corrected by the matchup of their classes
 * @param player
 */
export async function pickKingGuard(player: Player): Promise<KingGuardData> {
	const {
		CANDIDATES, RECENT_GUARDS_EXCLUDED, PLAYER_ADVANTAGE
	} = FightConstants.KING_GUARD.RATING;
	const [recentGuardIds, glories] = await Promise.all([
		LogsKingGuardFightsRequests.getLastGuardIds(player.keycloakId, RECENT_GUARDS_EXCLUDED),
		KingGuardStates.getGlories()
	]);
	const targetStrength = player.getGuardGloryPoints() - PLAYER_ADVANTAGE;
	const candidates = KingGuardDataController.instance.getAll()
		.filter(guard => !recentGuardIds.includes(guard.id))
		.flatMap(guard => {
			const glory = glories.get(guard.id);
			return glory === undefined
				? []
				: [
					{
						guard,
						gap: Math.abs(glory - getKingGuardClassMatchup(player.class, guard.classId) - targetStrength)
					}
				];
		})
		.sort((a, b) => a.gap - b.gap || a.guard.id - b.guard.id)
		.slice(0, CANDIDATES);
	return RandomUtils.crowniclesRandom.pick(candidates).guard;
}
