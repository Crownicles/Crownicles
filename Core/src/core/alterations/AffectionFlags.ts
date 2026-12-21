import Player from "../database/game/models/Player";
import { AffectionEffects } from "../../../../Lib/src/types/AlterationTypes";
import { Effect } from "../../../../Lib/src/types/Effect";

/**
 * The effects of an affection that are a plain flag (masked choices, fear, lost way, hunger...)
 */
export type AffectionFlag = {
	[Key in keyof AffectionEffects]-?: NonNullable<AffectionEffects[Key]> extends boolean ? Key : never;
}[keyof AffectionEffects];

export function hasEatenRationDuringAffection(player: Player): boolean {
	return (player.rationEatenAt?.valueOf() ?? Number.NEGATIVE_INFINITY) >= (player.affectionStartDate?.valueOf() ?? 0);
}

/**
 * The affection of the player, while it lasts, when it has the given flag
 * @param player
 * @param flag
 * @param date
 */
export function getAffectionWithFlag(player: Player, flag: AffectionFlag, date = new Date()): Effect | null {
	const affection = player.getAffection(date);

	// The effects a fusion left to the affection that replaced it count as its own
	return affection && player.getAffectionEffects(date)?.[flag] === true ? affection : null;
}

/**
 * Whether the affection of the player, while it lasts, has the given flag
 * @param player
 * @param flag
 * @param date
 */
export function hasAffectionFlag(player: Player, flag: AffectionFlag, date = new Date()): boolean {
	return getAffectionWithFlag(player, flag, date) !== null;
}
