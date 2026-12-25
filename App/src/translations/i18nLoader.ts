import i18next from "i18next";
import { AppIcons } from "@/src/AppIcons";
import { loadGameRules } from "@/src/rules/GameRules";
import type { AssetsBundle } from "../../../WsPackets/src/objects/AssetsBundle";
import { embeddedTranslations } from "@/src/translations/embeddedTranslations";

const warnedMissingKeys = new Set<string>();

i18next.init({
	lng: "fr",
	fallbackLng: "fr",
	resources: { fr: embeddedTranslations },
	interpolation: { escapeValue: false },
	initAsync: false,
	saveMissing: true,

	// A value the app forgot to give must not leave its marker in front of the player.
	missingInterpolationHandler: (text, match): string => {
		console.warn("Missing value", match[1], text);
		return "";
	},
	missingKeyHandler: (languages, namespace, key): void => {
		const language = languages[0] ?? "fr";
		if (__DEV__) {
			console.warn("Missing translation", language, namespace, key);
			return;
		}

		const identifier = `${namespace}:${key}`;
		if (!warnedMissingKeys.has(identifier)) {
			warnedMissingKeys.add(identifier);
			console.warn("Missing translation", language, namespace, key);
		}
	}
});

export function applyServerBundle(bundle: AssetsBundle): void {
	for (const [namespace, translations] of Object.entries(bundle.namespaces)) {
		i18next.addResourceBundle(bundle.language, namespace, translations, true, true);
	}
	AppIcons.reloadAppIcons(bundle.icons);
	loadGameRules(bundle.rules);
}

/**
 * Language i18next currently resolves keys in. Read through the module that owns the instance so
 * callers do not have to know how i18next is imported.
 */
export function currentLanguage(): string {
	return i18next.language;
}

/** The suffix i18next gives the variant of a text for a count in the current language, such as "_one". */
export function pluralSuffix(count: number): string {
	return i18next.services.pluralResolver.getSuffix(i18next.language, count);
}
