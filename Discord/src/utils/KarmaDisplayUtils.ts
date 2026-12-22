import { Language } from "../../../Lib/src/Language";
import i18n from "../translations/i18n";
import { StringUtils } from "./StringUtils";

/**
 * Add to a story whether it improves or worsens the karma of the player, never by how much
 */
export function withKarmaTrend(story: string, karma: number | undefined, lng: Language): string {
	if (!karma) {
		return story;
	}
	return StringUtils.joinLines([story, i18n.t(`smallEvents:karmaTrend.${karma > 0 ? "up" : "down"}`, { lng })]);
}
