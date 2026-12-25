import { BigEventConstants } from "../../../../Lib/src/constants/BigEventConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";

/**
 * Draw the health or the money an outcome really gives or takes, around the amount written in its event.
 * Uniform and centered, so the average stays the written amount, and too narrow to reach 0 or change its sign:
 * the smallest amounts stay as they are
 */
export function varyOutcomeAmount(amount: number): number {
	return amount + RandomUtils.variationInt(Math.floor(Math.abs(amount) * BigEventConstants.OUTCOME_VARIATION));
}
