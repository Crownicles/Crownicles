import { KarmaTier } from "../../../Lib/src/constants/KarmaConstants";
import { Language } from "../../../Lib/src/Language";
import i18n from "../translations/i18n";
import { StringUtils } from "./StringUtils";

/**
 * Change of the karma of the player, as told by the packets: both fields are there, or none when nothing changed
 */
type ShownKarmaChange = {
	karma?: number;
	karmaTier?: KarmaTier;
};

/**
 * What people think of the player once their karma changed, to put after the way it changed ("but people still distrust
 * you"). Empty when it did not change
 */
export function getKarmaReputation({
	karma, karmaTier
}: ShownKarmaChange, lng: Language): string {
	return karma && karmaTier
		? StringUtils.getRandomTranslation(`smallEvents:karmaReputation.${karma > 0 ? "up" : "down"}.${karmaTier}`, lng)
		: "";
}

/**
 * Add to a story whether it improves or worsens the karma of the player, never by how much, and what people think of them now
 */
export function withKarmaTrend(story: string, change: ShownKarmaChange, lng: Language): string {
	if (!change.karma) {
		return story;
	}
	const trend = change.karma > 0 ? "up" : "down";
	const reputation = getKarmaReputation(change, lng);
	return StringUtils.joinLines([
		story,
		reputation === ""
			? i18n.t(`smallEvents:karmaTrend.${trend}`, { lng })
			: i18n.t(`smallEvents:karmaTrendWithReputation.${trend}`, {
				lng, reputation
			})
	]);
}
