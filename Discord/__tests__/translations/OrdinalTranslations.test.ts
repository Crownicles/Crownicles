import {describe, expect, it} from "vitest";
import {LANGUAGE} from "../../../Lib/src/Language";
import i18n from "../../src/translations/i18n";

const ordinal = (lng: (typeof LANGUAGE.LANGUAGES)[number], count: number, context?: string): string => i18n.t("models:ordinals.get", {
	lng,
	count,
	context,
	ordinal: true
});

describe("Ordinals", () => {
	it("follow the English plural rules", () => {
		expect([1, 2, 3, 4, 11, 21, 22].map(count => ordinal(LANGUAGE.ENGLISH, count))).toEqual(["1st", "2nd", "3rd", "4th", "11th", "21st", "22nd"]);
	});

	it.each(LANGUAGE.LANGUAGES.filter(lng => lng !== LANGUAGE.ENGLISH && lng !== LANGUAGE.FRENCH))("never fall back on another language in %s", lng => {
		const fallbacks = [LANGUAGE.ENGLISH, LANGUAGE.FRENCH];
		for (const context of [undefined, "feminine"]) {
			for (const count of [1, 2, 3, 4, 8, 11, 21, 80, 800]) {
				expect(fallbacks.map(fallback => ordinal(fallback, count, context))).not.toContain(ordinal(lng, count, context));
			}
		}
	});
});
