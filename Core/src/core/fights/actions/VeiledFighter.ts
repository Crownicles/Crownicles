import type { Fighter } from "../fighter/Fighter";
import { VeilTalismanConstants } from "../../../../../Lib/src/constants/VeilTalismanConstants";

/**
 * Whether the fighter received the veil during this fight, which hides its weaknesses from its opponent
 */
export function isVeiled(fighter: Fighter): boolean {
	return fighter.fightActionsHistory.some(({ id }) => id === VeilTalismanConstants.AWAKENING_ACTION_ID);
}
