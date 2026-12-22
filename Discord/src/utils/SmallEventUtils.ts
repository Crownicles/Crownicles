import { Language } from "../../../Lib/src/Language";
import { Scenery } from "../../../Lib/src/types/Biome";
import i18n from "../translations/i18n";
import { StringUtils } from "./StringUtils";

const SMALL_EVENTS_NAMESPACE = "smallEvents:";
const SCENERIES_NAMESPACE = "smallEventsSceneries:";

/**
 * Returns a random text of a small event, drawn among the texts that are true everywhere and those written for the
 * sceneries around the player. The texts of a scenery have the same key as the common ones, followed by the scenery:
 * `smallEvents:pet.stories.item_m` is completed by `smallEventsSceneries:pet.stories.item_m.forest` in a forest.
 * @param key - The key of the common text or list of texts, in the `smallEvents` namespace
 * @param lng
 * @param sceneries - The sceneries of the packet or collector of the small event: none keeps the common texts only
 * @param replacements - A `context` picks the variant of the texts, like in any translation
 */
export function getRandomSmallEventText(
	key: string,
	lng: Language,
	sceneries: readonly Scenery[] | undefined,
	{
		context, ...replacements
	}: {
		[key: string]: unknown; context?: string;
	} = {}
): string {
	// Like i18next, a text without a variant for the context serves for all of them
	const contextKey = `${key}_${context}`;
	const commonKey = context && i18n.exists(contextKey, lng) ? contextKey : key;
	const sceneryKey = commonKey.replace(SMALL_EVENTS_NAMESPACE, SCENERIES_NAMESPACE);
	const keys = [
		commonKey,
		...(sceneries ?? [])
			.map(scenery => `${sceneryKey}.${scenery}`)
			.filter(textKey => i18n.exists(textKey, lng))
	];
	return StringUtils.pickRandom(keys.flatMap(textKey => i18n.tTexts(textKey, {
		lng, ...replacements
	})));
}

/**
 * Returns a random intro for any small event, using the translations defined in `smallEvents:intro`.
 * @param language
 * @param sceneries - The sceneries of the packet or collector of the small event
 */
export function getRandomSmallEventIntro(language: Language, sceneries?: readonly Scenery[]): string {
	return getRandomSmallEventText("smallEvents:intro", language, sceneries);
}
