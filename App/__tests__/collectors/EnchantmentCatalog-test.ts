import { readFileSync } from "node:fs";
import { join } from "node:path";
import { changeLanguage } from "i18next";
import {
	enchantmentCatalogItems, enchantmentEffect
} from "@/src/collectors/CityGuildItems";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import frenchApp from "../../../Lang/fr/app.json";

function subtitles(): string[] {
	return enchantmentCatalogItems().map(item => item.kind === "info" ? item.subtitle ?? "" : "");
}

describe("enchantment catalog", () => {
	beforeAll(async () => {
		await changeLanguage("fr");
	});

	it("tells the values the server sent, not a copy of its own", () => {
		applyServerBundle({
			language: "fr",
			namespaces: { app: frenchApp },
			icons: {},
			rules: {
				...fakeGameRules,
				enchantments: {
					...fakeGameRules.enchantments, attackPercent: 42, damageTakenPercent: 8.3
				}
			}
		});
		const texts = subtitles();
		expect(texts[0]).toContain("+42 %");
		expect(texts[2]).toContain("−8,3 %");
		expect(texts.join()).not.toContain("{{");
	});

	it.each([
		"fr",
		"en",
		"de",
		"es",
		"it",
		"pt",
		"id"
	])("tells what every enchantment does, in %s", language => {
		const effects = JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/app.json`), "utf8")).city.enchantmentEffects;
		const names = JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/items.json`), "utf8")).enchantments;
		const kinds = new Set(Object.keys(names).map(name => name.replace(/\d+$/u, "")));
		expect(new Set(Object.keys(effects))).toEqual(kinds);
	});

	it("gives the strength the server sent", () => {
		expect(enchantmentEffect("pveAttack3")).toContain("contre les monstres, jusqu'à +12 %");
	});
});
