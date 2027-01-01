export type Language = "fr" | "en" | "it" | "es" | "de" | "pt" | "id";

export class LANGUAGE {
	static readonly FRENCH: Language = "fr";

	static readonly ENGLISH: Language = "en";

	static readonly ITALIAN: Language = "it";

	static readonly SPANISH: Language = "es";

	static readonly PORTUGUESE: Language = "pt";

	static readonly GERMAN: Language = "de";

	static readonly INDONESIAN: Language = "id";

	static get LANGUAGES(): Language[] {
		return Object.values(LANGUAGE);
	}

	static get DEFAULT_LANGUAGE(): Language {
		return LANGUAGE.ENGLISH;
	}
}

export function isLanguage(value: unknown): value is Language {
	return typeof value === "string" && (LANGUAGE.LANGUAGES as string[]).includes(value);
}
