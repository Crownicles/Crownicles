import { Language } from "../../../Lib/src/Language";
import { Scenery } from "../../../Lib/src/types/Biome";
import {
	ARMOR_LOOKS, ArmorLook, ShownGear, WEAPON_LOOKS, WeaponLook
} from "../../../Lib/src/types/ShownGear";
import i18n from "../translations/i18n";
import { StringUtils } from "./StringUtils";

const SMALL_EVENTS_NAMESPACE = "smallEvents:";
const SCENERIES_NAMESPACE = "smallEventsSceneries:";

/**
 * Find the key of the variant of a text for a context and a count, as i18next does: the texts of a scenery complete this
 * variant. A text without a variant serves for all of them.
 */
function getVariantKey(key: string, lng: Language, {
	context, count
}: {
	context?: string; count?: unknown;
}): string {
	const contextSuffixes = context ? [`_${context}`, ""] : [""];
	const countSuffixes = typeof count === "number"
		? [
			...count === 0 ? ["_zero"] : [],
			`_${new Intl.PluralRules(lng).select(count)}`,
			""
		]
		: [""];
	return contextSuffixes
		.flatMap(contextSuffix => countSuffixes.map(countSuffix => `${key}${contextSuffix}${countSuffix}`))
		.find(variantKey => i18n.exists(variantKey, lng)) ?? key;
}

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
	const commonKey = getVariantKey(key, lng, {
		context, count: replacements.count
	});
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
 * Replacements of the texts telling the equipment of the player, which name it through `smallEvents:gear`:
 * `$t(smallEvents:gear.draw.{{weaponLook}})` is a drawn blade or raised fists
 * @param gear - The gear of the packet or collector of the small event
 */
export function getGearReplacements(gear: ShownGear | undefined): {
	weaponLook: WeaponLook; armorLook: ArmorLook;
} {
	return {
		weaponLook: gear?.weapon ?? WEAPON_LOOKS.ODD,
		armorLook: gear?.armor ?? ARMOR_LOOKS.ODD
	};
}

/**
 * Returns a random intro for any small event, using the translations defined in `smallEvents:intro`.
 * @param language
 * @param sceneries - The sceneries of the packet or collector of the small event
 */
export function getRandomSmallEventIntro(language: Language, sceneries?: readonly Scenery[]): string {
	return getRandomSmallEventText("smallEvents:intro", language, sceneries);
}
