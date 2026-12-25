import Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import {
	ACTIVITY_EXITS, ActivityExit
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	AlterationRequirement, BlockingAlteration, findBlockingAlteration
} from "./AlterationBlocking";
import { buildAffectionSheet } from "./AffectionSheet";
import {
	calculateTokenCost, canUseTokensAtLocation
} from "../report/ReportTravelService";
import { hidesTokenOffer } from "../onboarding/OnboardingTokens";
import { computeSetOffCost } from "./ActivityExits";

type RefusalDetails = Pick<RequirementEffectPacket, "affectionRefusal" | "affectionSheet" | "exits">;

/**
 * Whether the tokens can skip the activity of the player right now. Not affordable still counts: the button then opens
 * the token merchant, as the one of the report does
 */
function canSkipActivityWithTokens(player: Player): boolean {
	const tokenCost = calculateTokenCost(player.effectId, player.effectRemainingTime());
	if (!tokenCost.canUseTokens || !canUseTokensAtLocation(player)) {
		return false;
	}
	return !hidesTokenOffer(player, player.tokens >= tokenCost.cost);
}

/**
 * The exits of an activity a refusal offers as buttons, with when the player can take them right now. An exit missing
 * here is not a button of the refusals: the time potion is drunk with /drink, the guild bonus and the unlock come from
 * other players. Discord maps each exit to its button
 */
const OFFERED_EXITS: Partial<Record<ActivityExit, (player: Player) => boolean>> = {
	[ACTIVITY_EXITS.TOKENS]: canSkipActivityWithTokens,

	// A sleeping player can always wake up
	[ACTIVITY_EXITS.FORCED_WAKE]: () => true,

	// Setting off again on sore feet is only offered when it leaves the player alive
	[ACTIVITY_EXITS.SET_OFF]: player => computeSetOffCost(player, new Date()).canSetOff
};

/**
 * The exits of the activity the player can take right now from a refusal
 * @param player
 * @param activity
 */
export function getOfferedExits(player: Player, activity: Effect): ActivityExit[] {
	return activity.exits.filter(exit => OFFERED_EXITS[exit]?.(player) === true);
}

async function getRefusalDetails(player: Player, blocking: BlockingAlteration, date: Date): Promise<RefusalDetails> {
	if (!blocking.alteration.isAffection()) {
		const exits = getOfferedExits(player, blocking.alteration);
		return exits.length > 0 ? { exits } : {};
	}
	const affectionSheet = await buildAffectionSheet(player, date);
	return {
		...blocking.affectionRefusal ? { affectionRefusal: blocking.affectionRefusal } : {},
		...affectionSheet ? { affectionSheet } : {}
	};
}

/**
 * The packet telling the player why an alteration refuses what they asked: the state or the activity with its
 * remaining time and the exits they can take, or the affection with the reason of its refusal and its sheet
 * @param player
 * @param blocking
 * @param date
 */
export async function buildAlterationRefusalPacket(player: Player, blocking: BlockingAlteration, date = new Date()): Promise<RequirementEffectPacket> {
	return makePacket(RequirementEffectPacket, {
		currentEffectId: blocking.alteration.id,
		remainingTime: blocking.remainingTime,
		...await getRefusalDetails(player, blocking, date)
	});
}

/**
 * Refuse what the player asked when one of their alterations refuses it, and tell them why
 * @param player
 * @param requirement
 * @param response
 * @returns whether it is refused
 */
export async function refuseIfBlocked(player: Player, requirement: AlterationRequirement, response: CrowniclesPacket[]): Promise<boolean> {
	const date = new Date();
	const blocking = findBlockingAlteration(player, requirement, date);
	if (!blocking) {
		return false;
	}
	response.push(await buildAlterationRefusalPacket(player, blocking, date));
	return true;
}
