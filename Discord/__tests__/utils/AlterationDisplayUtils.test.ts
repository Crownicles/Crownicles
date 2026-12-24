import {
	describe, expect, it
} from "vitest";
import {
	buildAlterationEndedDescription, formatAffectionSheet, formatAffectionsCuredBy, formatSheetDuration
} from "../../src/utils/AlterationDisplayUtils";
import {
	AFFECTION_MINIMUM_DURATION_TRIGGERS, ALTERATION_END_CAUSES, ALTERATION_REMEDIES, COOKED_REMEDIES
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
	it("offers the nominal potion HP until the timer expires, but not for the trigger alone", () => {
		const hurt = sheet({
			endTime: NOW + 30_000, pendingTrigger: AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END,
			remedies: [{ remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN }]
		});
		const text = plain(formatAffectionSheet(hurt, lng, NOW));
		expect(text).toContain("−1 min par point de vie indiqué sur la potion, même si votre vie est au maximum.");
		expect(text).not.toContain("25 %");
		expect(formatAffectionSheet(hurt, lng, hurt.endTime)).not.toContain("Potion de soin");
	});

	it("tells what a full stomach does, without any remedy", () => {
		const text = plain(formatAffectionSheet(sheet({
			affectionId: "wellFed", effects: ["preventsHunger", "naturalEndHealthRatio"]
		}), lng, NOW));

		expect(text).toContain("La faim ne peut pas vous atteindre.");
		expect(text).toContain("**5 %** de votre vie maximale");
		expect(text).not.toContain("Remèdes");
	});

	it("tells the cold caught in wet clothes instead of a mere drying", () => {
		const end = {
			keycloakId: "id", alterationId: "soaked", cause: ALTERATION_END_CAUSES.NATURAL
		};

		expect(buildAlterationEndedDescription(end, lng)).toContain("ont fini de sécher");
		expect(buildAlterationEndedDescription({ ...end, caughtAffectionId: "freezing" }, lng)).toContain("le froid de la montagne vous a gagné");
	});

	it("tells how much slower a soaked character is", () => {
		const text = plain(formatAffectionSheet(sheet({
			affectionId: "soaked", effects: ["eventSpeedMultiplier"]
		}), lng, NOW));

		expect(text).toContain("votre vitesse baisse de **40 %**");
	});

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
				remedy: COOKED_REMEDIES.MOON_INFUSION, source: REMEDY_SOURCES.RECIPE_AT_COOKING_LEVEL, cookingLevel: 11
			}]
		}), lng, NOW)).toContain("**Infusion de lucidité** : recette apprise au niveau 11 de cuisine");
	});

	it("distinguishes campaign progress from cooking level", () => {
		expect(formatAffectionSheet(sheet({
			remedies: [{
				remedy: COOKED_REMEDIES.HEALING_BALM, source: REMEDY_SOURCES.RECIPE_PROGRESSION,
				progression: { requiredLevel: 10, requiredMissions: 15 }
			}]
		}), lng, NOW)).toContain("**Baume cicatrisant** : recette apprise au niveau 10 du personnage ou après 15 missions de campagne");
	});

	it("tells the natural end of an affection waiting for its trigger", () => {
		expect(formatAffectionSheet(sheet({
			endTime: NOW - HOUR_MS, pendingTrigger: AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END
		}), lng, NOW)).toContain("**Fin naturelle** : à la fin du prochain évènement");
		expect(formatAffectionSheet(sheet({
			affectionId: "lost", endTime: NOW - HOUR_MS, pendingTrigger: AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE
		}), lng, NOW)).toContain("**Fin naturelle** : au prochain choix de destination");
	});

	it("announces the outstanding condition before the deadline and stops mentioning it once met", () => {
		const lost = sheet({ affectionId: "lost", pendingTrigger: AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE });
		expect(formatAffectionSheet(lost, lng, NOW)).toContain("au plus tôt <t:1795266000:R>, une fois la prochaine destination choisie");
		expect(formatAffectionSheet(sheet({ pendingTrigger: AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END }), lng, NOW))
			.toContain("au plus tôt <t:1795266000:R>, une fois le prochain événement terminé");
		expect(formatAffectionSheet(sheet({}), lng, NOW)).not.toContain("au plus tôt");
	});

	it("distinguishes a complete cure from the effects left by tea and food", () => {
		const fever = sheet({
			affectionId: "feverish",
			remedies: [
				{ remedy: COOKED_REMEDIES.HERBAL_TEA, source: REMEDY_SOURCES.INVENTORY },
				{ remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN },
				{ remedy: ALTERATION_REMEDIES.MEAL, source: REMEDY_SOURCES.CITY_INN }
			]
		});
		const detail = formatAffectionSheet(fever, lng, NOW);
		expect(detail).toMatch(/Tisane.*soin partiel.*Gelé/u);
		expect(detail).toMatch(/Repas.*soin partiel.*Malade/u);
		expect(detail).toMatch(/Lit.*affection entièrement soignée/u);
		expect(formatSheetDuration(fever, lng, NOW)).not.toContain("Tisane");
		expect(formatAffectionsCuredBy(COOKED_REMEDIES.HERBAL_TEA, lng)).toMatch(/Fiévreux.*Gelé/u);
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

	it("keeps effects, inherited conditions and even ready remedies in the detailed sheet only", () => {
		const affection = sheet({
			inheritedFrom: ["injured"],
			pendingTrigger: AFFECTION_MINIMUM_DURATION_TRIGGERS.EVENT_END,
			effects: ["fragile", "healingMultiplier"],
			remedies: [
				{
					remedy: ALTERATION_REMEDIES.BED, source: REMEDY_SOURCES.CITY_INN, availableAt: NOW + HOUR_MS
				},
				{
					remedy: COOKED_REMEDIES.HERBAL_TEA, source: REMEDY_SOURCES.RECIPE_UNKNOWN
				},
				{
					remedy: COOKED_REMEDIES.HEALING_BALM, source: REMEDY_SOURCES.INVENTORY
				}
			]
		});
		expect(formatSheetDuration(affection, lng, NOW)).toBe(`${CrowniclesIcons.effects.hurt} **Blessé** · Fin <t:1795266000:R>`);
		expect(formatSheetDuration(affection, lng, affection.endTime)).toContain("jusqu'à la fin du prochain évènement");
		const detail = plain(formatAffectionSheet(affection, lng, NOW));
		expect(detail).toContain("**Baume cicatrisant** : dans votre inventaire");
		expect(detail).toContain("**Gravement blessé**");
		expect(detail).toContain("- Vous subissez plus de dégâts.\n- Les soins sont moins efficaces.");
		expect(detail).toContain("**Fin naturelle** : au plus tôt <t:1795266000:R>, une fois le prochain événement terminé");
		expect(detail).toContain("**Tisane médicinale**");
		expect(detail.indexOf("**Baume cicatrisant**")).toBeLessThan(detail.indexOf("**Lit**"));
		const later = formatAffectionSheet(affection, lng, affection.endTime);
		expect(later.indexOf("**Lit**")).toBeLessThan(later.indexOf("**Baume cicatrisant**"));
	});

	it("shows the healing cap and the health floor as concrete limits", () => {
		const injured = formatAffectionSheet(sheet({ affectionId: "injured", effects: ["maxHealthRatio"] }), lng, NOW);
		const freezing = formatAffectionSheet(sheet({ affectionId: "freezing", effects: ["spreadHealthLossRatio"] }), lng, NOW);
		expect(plain(injured)).toContain("**50 %** de votre vie maximale");
		expect(plain(freezing)).toContain(`**1** ${CrowniclesIcons.unitValues.health}`);
	});

	it("distinguishes the boat restriction from the random destination", () => {
		const lost = formatAffectionSheet(sheet({ affectionId: "lost", effects: ["randomDestination", "disoriented"] }), lng, NOW);
		expect(lost).toContain("au hasard");
		expect(lost).toContain("Vous ne pouvez pas rejoindre le bateau de votre guilde.");
	});

	it("keeps the exact Discord deadline even one second before expiry", () => {
		const detail = plain(formatAffectionSheet(sheet({ endTime: NOW + 1000 }), lng, NOW));
		expect(detail).toContain("<t:1795262401:R>");
		expect(detail).not.toContain("Remèdes");
		expect(formatSheetDuration(sheet({ endTime: NOW + 1000 }), lng, NOW)).toContain("<t:1795262401:R>");
	});
});
