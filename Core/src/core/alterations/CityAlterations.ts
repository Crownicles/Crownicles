import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { findBlockingAlteration } from "./AlterationBlocking";
import { buildAffectionSheet } from "./AffectionSheet";

type CityAlterationData = Pick<ReactionCollectorCityData, "affectionSheet" | "notaryPurchaseRefusal">;

/**
 * The alteration keeping the city closed to the player, null when its menu opens: an activity closes it (the report
 * shows the activity and its exits instead), an affection leaves it open
 * @param player
 * @param date
 */
export function findCityClosingAlteration(player: Player, date: Date): Effect | null {
	return findBlockingAlteration(player, {
		action: BLOCKABLE_ACTIONS.CITY,
		disallowedEffects: [Effect.NOT_STARTED, Effect.DEAD]
	}, date)?.alteration ?? null;
}

/**
 * What the city tells of the affection of the player: its sheet at the head of the city and in « Se soigner », and the
 * affection refusing the purchases at the notary
 * @param player
 * @param date
 */
export async function buildCityAlterationData(player: Player, date: Date): Promise<CityAlterationData> {
	const affectionSheet = await buildAffectionSheet(player, date);
	const notaryBlocking = findBlockingAlteration(player, { action: BLOCKABLE_ACTIONS.NOTARY_PURCHASE }, date);
	return {
		...affectionSheet ? { affectionSheet } : {},
		...notaryBlocking?.affectionRefusal
			? {
				notaryPurchaseRefusal: {
					affectionId: notaryBlocking.alteration.id,
					refusal: notaryBlocking.affectionRefusal
				}
			}
			: {}
	};
}
