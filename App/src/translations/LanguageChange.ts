import {
	useEffect, useSyncExternalStore
} from "react";
import { AppState } from "react-native";
import {
	AssetsManager, CachedBundle
} from "@/src/assets/AssetsManager";
import {
	LanguageChoice, languageOf, languagePreference, PHONE_LANGUAGE, phoneLanguage
} from "@/src/translations/AppLanguage";
import { Language } from "@/src/translations/Language";
import {
	applyServerBundle, currentLanguage, subscribeToLanguage, switchLanguage
} from "@/src/translations/i18nLoader";

/** Right after an update the cached texts lack the new ones: they only serve when the server cannot be reached. */
async function fetchTexts(language: Language, cached: CachedBundle | null): Promise<CachedBundle> {
	try {
		return await AssetsManager.syncBundle(language, cached);
	}
	catch (error) {
		if (cached) {
			return cached;
		}
		throw error;
	}
}

/** Hands over the texts to start with, then the refreshed ones when it started from those already on the device. */
export async function loadTexts(language: Language, onTexts: (texts: CachedBundle) => void): Promise<void> {
	const cached = await AssetsManager.loadCachedBundle(language);
	if (!cached || !AssetsManager.isUpToApp(cached)) {
		onTexts(await fetchTexts(language, cached));
		return;
	}
	onTexts(cached);
	AssetsManager.syncBundle(language, cached)
		.then(onTexts)
		.catch(error => console.warn("Failed to revalidate cached translation bundle:", error));
}

let lastChange = 0;

/** Its texts are there before the app speaks a language; of two changes asked in a row, only the last one counts. */
async function speak(language: Language): Promise<boolean> {
	const change = ++lastChange;
	if (language !== currentLanguage()) {
		await loadTexts(language, texts => applyServerBundle(texts.bundle));
	}
	if (change !== lastChange) {
		return false;
	}
	await switchLanguage(language);
	return true;
}

/** The choice is only kept once its texts are there: refused offline, the app stays as it was. */
export async function chooseLanguage(choice: LanguageChoice): Promise<void> {
	if (await speak(languageOf(choice))) {
		languagePreference.set(choice);
	}
}

/**
 * The language on screen. Texts are read once by the screens, so whoever draws some takes it as its key: a new language draws
 * them again, while the session, the open questions and the place in the app stay above.
 */
export function useLanguage(): string {
	return useSyncExternalStore(subscribeToLanguage, currentLanguage, currentLanguage);
}

/** Android lets the player change the phone's language without closing the app: it is looked at each time they come back. */
export function usePhoneLanguage(): void {
	useEffect(() => {
		let known = phoneLanguage();
		const subscription = AppState.addEventListener("change", state => {
			const current = phoneLanguage();
			if (state !== "active" || current === known) {
				return;
			}
			known = current;
			if (languagePreference.getSnapshot() === PHONE_LANGUAGE) {
				speak(current).catch(error => console.warn("The phone's language could not be followed:", error));
			}
		});
		return (): void => subscription.remove();
	}, []);
}
