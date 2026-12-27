/** Where zero is counted in the singular: « 0 pensionnaire ». */
const SINGULAR_ZERO: ReadonlySet<string> = new Set(["fr", "pt"]);

/** The two forms our texts are written in. */
export function pluralForm(language: string, count: number): "one" | "other" {
	return count === 1 || count === 0 && SINGULAR_ZERO.has(language.split("-")[0]) ? "one" : "other";
}

/** The engine of the phones has no plural rules: without them i18next counts as in English, whatever the language. */
class TwoFormPluralRules {
	constructor(private readonly language: string) {}

	select(count: number): string {
		return pluralForm(this.language, count);
	}

	resolvedOptions(): { pluralCategories: string[] } {
		return { pluralCategories: ["one", "other"] };
	}
}

if (typeof Intl.PluralRules === "undefined") {
	Object.defineProperty(Intl, "PluralRules", {
		value: TwoFormPluralRules, configurable: true, writable: true
	});
}
