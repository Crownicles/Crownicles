import {
	describe, expect, it
} from "vitest";
import i18n from "../../src/translations/i18n";
import { getGearReplacements } from "../../src/utils/SmallEventUtils";
import { LANGUAGE } from "../../../Lib/src/Language";
import {
	ARMOR_LOOKS, WEAPON_LOOKS
} from "../../../Lib/src/types/ShownGear";

const lng = LANGUAGE.FRENCH;

function protect(armor: typeof ARMOR_LOOKS[keyof typeof ARMOR_LOOKS]): string {
	return i18n.t("smallEvents:fightPet.fightPetActions.protect.success", {
		lng, ...getGearReplacements({
			weapon: WEAPON_LOOKS.BLADE, armor
		})
	});
}

describe("small event texts telling the gear of the player", () => {
	it("only raises a shield when the player has one", () => {
		expect(protect(ARMOR_LOOKS.SHIELD)).toMatch(/^Vous levez votre bouclier haut devant vous, prêt/u);
		expect(protect(ARMOR_LOOKS.HEAVY_ARMOR)).toMatch(/^Vous rentrez la tête dans votre armure, prêt/u);
		expect(protect(ARMOR_LOOKS.NONE)).toMatch(/^Vous croisez les bras devant vous, prêt/u);
	});

	it("only draws a blade when the player has one", () => {
		const story = (weapon: typeof WEAPON_LOOKS[keyof typeof WEAPON_LOOKS]): string => i18n.tArray("smallEvents:winPersonalXP.stories", {
			lng, returnObjects: true, ...getGearReplacements({
				weapon, armor: ARMOR_LOOKS.NONE
			})
		})[1];

		expect(story(WEAPON_LOOKS.BLADE)).toContain("Vous dégainez votre lame, et en venez aussitôt à bout.");
		expect(story(WEAPON_LOOKS.BARE_HANDS)).toContain("Vous levez les poings, et en venez aussitôt à bout.");
	});

	it("stays readable when the packet does not tell the gear", () => {
		expect(getGearReplacements(undefined)).toEqual({
			weaponLook: WEAPON_LOOKS.ODD, armorLook: ARMOR_LOOKS.ODD
		});
	});

	it.each(LANGUAGE.LANGUAGES)("has a phrase for every look in %s", language => {
		const looks = {
			draw: WEAPON_LOOKS, threaten: WEAPON_LOOKS, grip: WEAPON_LOOKS, guard: ARMOR_LOOKS, hide: ARMOR_LOOKS, emblem: ARMOR_LOOKS
		};
		for (const [phrase, values] of Object.entries(looks)) {
			for (const look of Object.values(values)) {
				expect(i18n.exists(`smallEvents:gear.${phrase}.${look}`, language), `${phrase}.${look}`).toBe(true);
			}
		}
	});
});
