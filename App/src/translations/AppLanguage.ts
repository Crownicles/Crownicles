import { getLocales } from "expo-localization";
import { DevicePreference } from "@/src/preferences/DevicePreference";
import {
	Language, LANGUAGE
} from "@/src/translations/Language";

/** The app speaks the phone's language until the player picks one of the game's. */
export const PHONE_LANGUAGE = "phone";
export type LanguageChoice = Language | typeof PHONE_LANGUAGE;

/** Each language in its own words, for a player to find theirs whatever the app is written in. */
export const LANGUAGE_NAMES: Record<Language, string> = {
	fr: "Français",
	en: "English",
	de: "Deutsch",
	es: "Español",
	it: "Italiano",
	pt: "Português",
	id: "Bahasa Indonesia"
};

/** Android still names Indonesian by the code it had before 1989. */
const FORMER_CODES: Partial<Record<string, Language>> = { in: LANGUAGE.INDONESIAN };

/** Kept on this device only: the language of Discord is another setting, which this one never touches. */
export const languagePreference = new DevicePreference<LanguageChoice>("language", [PHONE_LANGUAGE, ...LANGUAGE.LANGUAGES], PHONE_LANGUAGE);

/** The phone's language, or English when the game is not written in it. */
export function phoneLanguage(): Language {
	const code = getLocales()[0]?.languageCode ?? "";
	return LANGUAGE.LANGUAGES.find(language => language === code) ?? FORMER_CODES[code] ?? LANGUAGE.DEFAULT_LANGUAGE;
}

export function languageOf(choice: LanguageChoice): Language {
	return choice === PHONE_LANGUAGE ? phoneLanguage() : choice;
}
