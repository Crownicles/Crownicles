import { renderHook } from "@testing-library/react-native";
import {
	AppState, AppStateStatus
} from "react-native";
import { getLocales } from "expo-localization";
import {
	AssetsManager, CachedBundle
} from "@/src/assets/AssetsManager";
import {
	LANGUAGE_NAMES, languagePreference, PHONE_LANGUAGE, phoneLanguage
} from "@/src/translations/AppLanguage";
import {
	chooseLanguage, usePhoneLanguage
} from "@/src/translations/LanguageChange";
import {
	currentLanguage, switchLanguage
} from "@/src/translations/i18nLoader";
import {
	Language, LANGUAGE
} from "@/src/translations/Language";
import { i18n } from "@/src/translations/i18n";
import { fakeGameRules } from "@/src/testing/fakeGameRules";

jest.mock("@/src/assets/AssetsManager", () => ({ AssetsManager: {
	loadCachedBundle: jest.fn(), syncBundle: jest.fn(), isUpToApp: jest.fn(() => true)
} }));

function phoneSpeaks(languageCode: string): void {
	jest.mocked(getLocales).mockReturnValue([{ languageCode }] as unknown as ReturnType<typeof getLocales>);
}

function textsOf(language: Language): CachedBundle {
	return {
		etag: language,
		bundle: {
			language, namespaces: { app: { auth: { title: `Crownicles ${language}` } } }, icons: {}, rules: fakeGameRules
		}
	};
}

describe("language of the app", () => {
	beforeEach(async () => {
		phoneSpeaks("fr");
		languagePreference.set(PHONE_LANGUAGE);
		await switchLanguage("fr");
		jest.mocked(AssetsManager.loadCachedBundle).mockResolvedValue(null);
		jest.mocked(AssetsManager.syncBundle).mockImplementation(language => Promise.resolve(textsOf(language)));
	});

	it("follows the phone, in English when the game is not written in its language", () => {
		phoneSpeaks("de");
		expect(phoneLanguage()).toBe("de");
		phoneSpeaks("nl");
		expect(phoneLanguage()).toBe("en");
		phoneSpeaks("in");
		expect(phoneLanguage()).toBe("id");
	});

	it("names every language of the game", () => {
		expect(Object.keys(LANGUAGE_NAMES).sort()).toEqual([...LANGUAGE.LANGUAGES].sort());
	});

	it("speaks the chosen language at once and keeps the choice", async () => {
		await chooseLanguage("de");
		expect(currentLanguage()).toBe("de");
		expect(i18n.t("app:auth.title")).toBe("Crownicles de");
		expect(languagePreference.getSnapshot()).toBe("de");
	});

	it("stays as it was when the texts cannot be downloaded", async () => {
		jest.mocked(AssetsManager.syncBundle).mockRejectedValue(new Error("offline"));
		await expect(chooseLanguage("it")).rejects.toThrow("offline");
		expect(currentLanguage()).toBe("fr");
		expect(languagePreference.getSnapshot()).toBe(PHONE_LANGUAGE);
	});

	it("only keeps the last of two choices made in a row", async () => {
		let slow!: () => void;
		jest.mocked(AssetsManager.syncBundle).mockImplementationOnce(language => new Promise(resolve => {
			slow = (): void => resolve(textsOf(language));
		}));
		const first = chooseLanguage("es");
		await chooseLanguage("pt");
		slow();
		await first;
		expect(currentLanguage()).toBe("pt");
		expect(languagePreference.getSnapshot()).toBe("pt");
	});

	it("follows a phone whose language changed while the app was away, unless the player chose one", async () => {
		const listeners: ((state: AppStateStatus) => void)[] = [];
		jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
			listeners.push(listener);
			return { remove: jest.fn() };
		});
		await renderHook(() => usePhoneLanguage());
		const comeBack = async (): Promise<void> => {
			listeners.forEach(listener => listener("active"));
			await new Promise(resolve => setTimeout(resolve, 0));
		};
		phoneSpeaks("it");
		await comeBack();
		expect(currentLanguage()).toBe("it");
		await chooseLanguage("de");
		phoneSpeaks("es");
		await comeBack();
		expect(currentLanguage()).toBe("de");
	});
});
