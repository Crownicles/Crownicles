import {
	describe, expect, it
} from "vitest";
import {
	formatAffectionHeadline, formatAffectionSheet
} from "../../src/utils/AlterationDisplayUtils";
import {
	ALTERATION_REMEDIES, COOKED_REMEDIES
} from "../../../Lib/src/constants/AlterationConstants";
import { REMEDY_SOURCES } from "../../../Lib/src/constants/AffectionSheetConstants";
import { AffectionSheet } from "../../../Lib/src/types/AffectionSheet";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { LANGUAGE } from "../../../Lib/src/Language";
import i18n from "../../src/translations/i18n";

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 60 * 60 * 1000;
const lng = LANGUAGE.FRENCH;

/**
 * The durations are formatted with non-breaking spaces
 */
function plain(text: string): string {
	return text.replace(/[\u00a0\u202f]/gu, " ");
}

function sheet(values: Partial<AffectionSheet>): AffectionSheet {
	return {
		affectionId: "hurt",
		endTime: NOW + HOUR_MS,
		effects: [],
		remedies: [],
		...values
	};
}

describe("The sheet of an affection on Discord", () => {
	it("tells when a remedy can be taken again", () => {
		const text = plain(formatAffectionSheet(sheet({
			remedies: [
				{
					remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN, availableAt: NOW + 2 * HOUR_MS
				},
				{
					remedy: ALTERATION_REMEDIES.MEAL, source: REMEDY_SOURCES.CITY_INN, availableAt: NOW - HOUR_MS
				}
			]
		}), lng, NOW));

		expect(text).toContain("**Lit** : à l'auberge de cette ville · Disponible <t:1795269600:R>");
		expect(text).toContain("**Repas** : à l'auberge de cette ville\n");
		expect(text.indexOf("**Repas**")).toBeLessThan(text.indexOf("**Lit**"));
	});

	it("tells the cooking level teaching the recipe of a remedy the player does not know yet", () => {
		expect(formatAffectionSheet(sheet({
			remedies: [{
				remedy: COOKED_REMEDIES.FIERY_BROTH, source: REMEDY_SOURCES.RECIPE_AT_COOKING_LEVEL, cookingLevel: 31
			}]
		}), lng, NOW)).toContain("**Bouillon ardent** : recette apprise au niveau 31 de cuisine");
	});

	it("tells the natural end of an affection waiting for its trigger", () => {
		expect(formatAffectionSheet(sheet({ endTime: NOW - HOUR_MS }), lng, NOW)).toContain("**Fin naturelle** : à la fin du prochain évènement");
		expect(formatAffectionSheet(sheet({
			affectionId: "lost", endTime: NOW - HOUR_MS
		}), lng, NOW)).toContain("**Fin naturelle** : au prochain choix de destination");
	});

	it("names each remedy and each source of the game", () => {
		const remedies = [...Object.values(ALTERATION_REMEDIES), ...Object.values(COOKED_REMEDIES)];
		for (const remedy of remedies) {
			expect(CrowniclesIcons.alterationRemedies[remedy]).toBeDefined();
			expect(i18n.t(`models:alterations.remedies.${remedy}`, { lng })).not.toContain("models:");
		}
		for (const source of Object.values(REMEDY_SOURCES)) {
			expect(i18n.t(`models:alterations.remedySources.${source}`, { lng })).not.toContain("models:");
		}
	});

	it("shows only remedies at hand in the report and keeps every option in the detailed sheet", () => {
		const affection = sheet({
			effects: ["fragile", "healingMultiplier"],
			remedies: [
				{
					remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN, availableAt: NOW + HOUR_MS
				},
				{
					remedy: COOKED_REMEDIES.CRYSTAL_OINTMENT, source: REMEDY_SOURCES.RECIPE_UNKNOWN
				},
				{
					remedy: COOKED_REMEDIES.POULTICE, source: REMEDY_SOURCES.INVENTORY
				}
			]
		});
		const headline = plain(formatAffectionHeadline(affection, lng, NOW));
		expect(headline).toContain("**Cataplasme** : dans votre inventaire");
		expect(headline).not.toMatch(/Lit|Onguent/u);
		expect(headline).toContain("- Vous perdez davantage de vie.\n- Vos soins sont réduits.");
		const detail = plain(formatAffectionSheet(affection, lng, NOW));
		expect(detail).toContain("**Fin naturelle** : <t:1795266000:R>");
		expect(detail).not.toContain("encore 1 heure");
		expect(detail).toContain("**Onguent de cristal**");
		expect(detail.indexOf("**Cataplasme**")).toBeLessThan(detail.indexOf("**Lit**"));
		expect(formatAffectionHeadline(affection, lng, NOW + HOUR_MS)).toContain("Lit");
	});

	it("keeps the exact Discord deadline even one second before expiry", () => {
		const detail = plain(formatAffectionSheet(sheet({ endTime: NOW + 1000 }), lng, NOW));
		expect(detail).toContain("<t:1795262401:R>");
		expect(detail).not.toContain("Remèdes");
		expect(plain(formatAffectionHeadline(sheet({}), lng, NOW))).toBe("🤕 **Blessé** · Fin <t:1795266000:R>");
	});
});
