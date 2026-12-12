import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";
import {
	ReactionCollectorApartmentBuyReaction,
	ReactionCollectorCityBuyHomeReaction,
	ReactionCollectorCityData,
	ReactionCollectorCityMoveHomeReaction,
	ReactionCollectorCityUpgradeHomeReaction,
	ReactionCollectorGuildDomainNotaryReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { findBlockingAlteration } from "./AlterationBlocking";
import { buildAffectionSheet } from "./AffectionSheet";
import { refuseIfBlocked } from "./AlterationRefusal";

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

/**
 * The purchases at the notary, which an affection can refuse (nothing gets signed while drunk). Claiming a rent is not
 * one of them, nor paying a debt
 */
const NOTARY_PURCHASE_REACTIONS: ReadonlySet<string> = new Set([
	ReactionCollectorCityBuyHomeReaction.name,
	ReactionCollectorCityUpgradeHomeReaction.name,
	ReactionCollectorCityMoveHomeReaction.name,
	ReactionCollectorApartmentBuyReaction.name,
	ReactionCollectorGuildDomainNotaryReaction.name
]);

/**
 * Refuse a reaction of the city an alteration of the player refuses, telling why. The menu already hides what is
 * refused: this guards the reactions themselves, checked again when they arrive
 * @param player
 * @param reactionType
 * @param response
 * @returns whether the reaction is refused
 */
export async function refuseCityReaction(player: Player, reactionType: string, response: CrowniclesPacket[]): Promise<boolean> {
	if (!NOTARY_PURCHASE_REACTIONS.has(reactionType)) {
		return false;
	}
	return await refuseIfBlocked(player, { action: BLOCKABLE_ACTIONS.NOTARY_PURCHASE }, response);
}
