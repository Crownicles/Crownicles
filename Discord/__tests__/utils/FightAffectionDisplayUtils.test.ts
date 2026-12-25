import {
	describe, expect, it
} from "vitest";
import {
	FIGHT_AFFECTION_PERSPECTIVES, formatDefenderAffection, formatFightAffectionShare, formatFighterAffection
} from "../../src/utils/FightAffectionDisplayUtils";
import {
	FIGHT_BACKGROUND_EFFECTS, FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects
} from "../../../Lib/src/types/FightAffection";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";

const FROZEN: FighterAffectionEffects = {
	affectionId: "freezing",
	startingState: {
		alterationId: "frozen", outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
	},
	backgroundEffects: []
};

const PROTECTED_FROM_FREEZE: FighterAffectionEffects = {
	...FROZEN,
	startingState: {
		alterationId: "frozen", outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED, enchantmentId: "burnedDamage1"
	}
};

describe("formatFighterAffection", () => {
	it("tells the player before the fight the starting state it will have, or the enchantment protecting from it", () => {
		expect(formatFighterAffection(FROZEN, FIGHT_AFFECTION_PERSPECTIVES.SELF, "fr"))
			.toBe(`${CrowniclesIcons.effects.freezing} **Gelé** : vous commencerez le combat gelé`);
		expect(formatFighterAffection(PROTECTED_FROM_FREEZE, FIGHT_AFFECTION_PERSPECTIVES.SELF, "fr"))
			.toBe(`${CrowniclesIcons.effects.freezing} **Gelé** : votre Aspect de feu vous en protège`);
	});

	it("tells what the affection does to a fighter, its starting state then its background effects", () => {
		expect(formatFighterAffection({
			affectionId: "injured",
			startingState: {
				alterationId: "bleeding", outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
			},
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN, multiplier: 1.25
			}]
		}, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, "fr")).toBe(`${CrowniclesIcons.effects.injured} **Gravement blessé** : commence le combat en train de saigner et dégâts reçus +25 %`);
		expect(formatFighterAffection(PROTECTED_FROM_FREEZE, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, "fr")).toContain("son Aspect de feu l'en protège");
	});

	it("tells the weapon protected from a starting state when the enchantment is not known", () => {
		expect(formatFighterAffection({
			...FROZEN,
			startingState: {
				alterationId: "frozen", outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED
			}
		}, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, "fr")).toContain("son arme l'en protège");
	});

	it("tells the weapon softening the affection, before the background effects it softened", () => {
		const softenedFever: FighterAffectionEffects = {
			affectionId: "feverish",
			startingState: {
				alterationId: "confused", outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
			},
			backgroundEffects: [{
				effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.75
			}],
			softenedBy: "frozenDamage1"
		};

		expect(formatFighterAffection(softenedFever, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, "fr"))
			.toBe(`${CrowniclesIcons.effects.feverish} **Fiévreux** : commence le combat confus, son Aspect de givre l'adoucit et soins reçus -25 %`);
		expect(formatFighterAffection(softenedFever, FIGHT_AFFECTION_PERSPECTIVES.SELF, "fr")).toContain("votre Aspect de givre l'adoucit");
	});

	it("tells every background effect of an affection", () => {
		expect(formatFighterAffection({
			affectionId: "sick",
			backgroundEffects: [
				{
					effect: FIGHT_BACKGROUND_EFFECTS.HEALING, multiplier: 0.5
				},
				{
					effect: FIGHT_BACKGROUND_EFFECTS.SPEED, multiplier: 0.5
				}
			]
		}, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, "fr")).toContain("soins reçus -50 % et vitesse -50 %");
	});
});

describe("formatFightAffectionShare", () => {
	it("tells the part of the affection in the damages and in the heals", () => {
		expect(formatFightAffectionShare({
			affectionId: "hurt", multiplier: 1.25
		}, "damages", "fr")).toBe(` (dont +25 % ${CrowniclesIcons.effects.hurt})`);
		expect(formatFightAffectionShare({
			affectionId: "sick", multiplier: 0.5
		}, "energy", "fr")).toBe(` (soin -50 % ${CrowniclesIcons.effects.sick})`);
	});
});

describe("formatDefenderAffection", () => {
	it("tells an attacked player what its affection did, with the hint of the Talisman du Voile", () => {
		const text = formatDefenderAffection(FROZEN, "fr");

		expect(text).toContain("Votre affection a pesé sur ce combat");
		expect(text).toContain("**Gelé** : commence le combat gelé");
		expect(text).toContain("Talisman du Voile");
	});

	it("tells nothing when the affection did nothing", () => {
		expect(formatDefenderAffection(undefined, "fr")).toBe("");
	});
});
