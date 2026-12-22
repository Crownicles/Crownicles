import Player from "../database/game/models/Player";
import { OnboardingConstants } from "../../../../Lib/src/constants/OnboardingConstants";
import { isOnNewcomerCastleWay } from "./OnboardingZone";

/** On the newcomer's way through the king's castle, reports only give a hint of experience, so the first levels come at a calmer pace. */
export function reportExperience(player: Player, amount: number): number {
	return isOnNewcomerCastleWay(player)
		? Math.min(amount, OnboardingConstants.KING_CASTLE_MAX_REPORT_EXPERIENCE)
		: amount;
}
