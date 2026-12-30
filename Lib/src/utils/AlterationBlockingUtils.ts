import {
	ACTIVITY_FAMILY_BLOCKS,
	ActivityFamily,
	AFFECTION_BLOCKING_FLAGS,
	AFFECTION_FLAG_BLOCKS,
	AffectionBlockingFlag,
	BlockableAction
} from "../constants/AlterationBlockingConstants";
import { AffectionEffects } from "../types/AlterationTypes";

/**
 * Whether an activity of this family refuses the action
 * @param family - The family of the activity, undefined for a state or an affection
 * @param action
 */
export function familyRefuses(family: ActivityFamily | undefined, action: BlockableAction): boolean {
	return family !== undefined && ACTIVITY_FAMILY_BLOCKS[family].includes(action);
}

/**
 * The first flag of the effects of an affection refusing the action, null when the affection lets it through. Read the
 * effects the affection really has (a fusion may inherit some), not only the ones of its definition
 * @param effects
 * @param action
 */
export function getRefusingFlag(effects: AffectionEffects, action: BlockableAction): AffectionBlockingFlag | null {
	return Object.values(AFFECTION_BLOCKING_FLAGS).find(flag => effects[flag] === true && AFFECTION_FLAG_BLOCKS[flag].includes(action)) ?? null;
}
