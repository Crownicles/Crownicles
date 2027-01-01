import { pluralForm } from "@/src/translations/PluralRules";

describe("plurals on a phone without plural rules", () => {
	it("counts zero in the singular in French and Portuguese only", () => {
		expect([
			"fr",
			"pt",
			"en",
			"de"
		].map(language => pluralForm(language, 0))).toEqual([
			"one",
			"one",
			"other",
			"other"
		]);
	});
	it("keeps one singular and the rest plural everywhere", () => {
		expect([
			1,
			2,
			1_000_000
		].map(count => pluralForm("fr", count))).toEqual([
			"one",
			"other",
			"other"
		]);
		expect(pluralForm("en", 1)).toBe("one");
	});
});
