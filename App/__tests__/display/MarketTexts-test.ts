import { readFileSync } from "node:fs";
import { join } from "node:path";
import { titledText } from "@/src/display/ShopReport";

type Texts = { [key: string]: string | Texts };

function everyText(texts: string | Texts): string[] {
	return typeof texts === "string" ? [texts] : Object.values(texts).flatMap(everyText);
}

describe("the advisor's texts", () => {
	it.each([
		"fr",
		"en",
		"de",
		"es",
		"it",
		"pt",
		"id"
	])("open on the moment or the subject they speak about, in %s", language => {
		const commands = JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/commands.json`), "utf8"));
		const analysis = commands.shop.shopItems.marketAnalysis;
		const forecasts = everyText([
			analysis.kingsMoney,
			analysis.plants,
			analysis.newPlants
		] as unknown as Texts);
		expect(forecasts.length).toBeGreaterThan(30);
		for (const {
			title, text
		} of [...forecasts, analysis.rotation].map(titledText)) {
			expect(title).toMatch(/^[^*:]+$/u);
			expect(text).toMatch(/^[^:•]/u);
		}
		for (const heading of [analysis.kingsMoneyTitle, analysis.plantsTitle]) {
			expect(titledText(heading).title).toMatch(/^[^*:]+$/u);
		}
	});
});
