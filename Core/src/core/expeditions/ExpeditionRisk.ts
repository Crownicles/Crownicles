import { ExpeditionConstants } from "../../../../Lib/src/constants/ExpeditionConstants";
import { SkyConstants } from "../../../../Lib/src/constants/SkyConstants";
import { MathUtils } from "../utils/MathUtils";

/**
 * Keep a risk within its bounds, an iridescent pet being safer on every expedition. The risk told before the departure
 * and the applied one both go through it, so that the colors of an aurora count the same in both
 */
export function applyIridescence(risk: number, iridescent: boolean): number {
	return MathUtils.clamp(iridescent ? risk - SkyConstants.IRIDESCENT_RISK_REDUCTION : risk, 0, ExpeditionConstants.PERCENTAGE.MAX);
}
