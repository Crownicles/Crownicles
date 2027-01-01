import { changeLanguage } from "i18next";
import { AffectionSheet } from "ws-packets/src/objects/Affection";
import {
	affectionEffects, affectionTimeLeft, curedByRemedy, extraDamageStory, moneyBlessingStory, noticeCaption, remedyLines, remedyOutcome
} from "@/src/display/Affections";
import {
	AFFECTION_PERSPECTIVES, fightAffection
} from "@/src/display/FightAffections";
import { commandRejectionMessage } from "@/src/display/CommandRejection";
import { applyServerBundle } from "@/src/translations/i18nLoader";
import { fakeGameRules } from "@/src/testing/fakeGameRules";
import app from "../../../Lang/fr/app.json";
import bot from "../../../Lang/fr/bot.json";
import commands from "../../../Lang/fr/commands.json";
import error from "../../../Lang/fr/error.json";
import items from "../../../Lang/fr/items.json";
import models from "../../../Lang/fr/models.json";

const NOW = 1_900_000_000_000;
const HOUR_MS = 3_600_000;

/** A fever a bed cures and a soup only eases, the soup being for sale somewhere else. */
const FEVER: AffectionSheet = {
	affectionId: "feverish",
	endTime: NOW + 3 * HOUR_MS,
	pendingTrigger: "eventEnd",
	effects: ["healingMultiplier", "maxHealthRatio"],
	remedies: [
		{
			remedy: "hotSoup", source: "recipeMerchants", cure: { remainingAffectionId: "sick" }
		},
		{
			remedy: "bed", source: "cityInn", atHand: true, cure: {}
		},
		{
			remedy: "meal", source: "cityInn", atHand: true, availableAt: NOW + HOUR_MS, cure: { remainingAffectionId: "sick" }
		}
	]
};

describe("affections written with the French translations", () => {
	beforeAll(async () => {
		await changeLanguage("fr");
		applyServerBundle({
			language: "fr",
			namespaces: {
				app, bot, commands, error, items, models
			},
			icons: { effects: {
				feverish: "🤧", scared: "😨"
			} },
			rules: fakeGameRules
		});
	});

	it("counts the time, then waits for the moment of the journey that ends the affection", () => {
		expect(affectionTimeLeft(FEVER, NOW)).toBe("Au moins 3\u00A0h, puis jusqu'à la fin d'un événement");
		expect(affectionTimeLeft(FEVER, FEVER.endTime)).toBe("Jusqu'à la fin du prochain événement");
		expect(affectionTimeLeft({ endTime: NOW + HOUR_MS }, NOW)).toBe("Encore 1\u00A0h");
	});

	it("quotes the values Core sends in what the affection does", () => {
		expect(affectionEffects(FEVER)[1]).toContain("70 %");
	});

	it("lists first what the player can take now, with what each remedy leaves of the affection", () => {
		const [bed, ...others] = remedyLines(FEVER, NOW);
		expect(bed).toMatchObject({
			name: "Lit", ready: true
		});
		expect(bed.source).toContain("Soigne entièrement l'affection.");
		expect(others.map(remedy => remedy.ready)).toEqual([false, false]);
		expect(others[0].source).toContain("Soin partiel, il restera : Malade.");
		expect(others[1].source).toContain("Disponible dans 1\u00A0h.");
	});

	it("tells what a bed or a meal does to the affection, and nothing when it does nothing", () => {
		expect(remedyOutcome(FEVER, "bed")).toBe("Soigne : Fiévreux");
		expect(remedyOutcome(FEVER, "meal")).toBe("Soigne en partie : Fiévreux → Malade");
		expect(remedyOutcome(FEVER, "sleep")).toBeNull();
		expect(remedyOutcome(undefined, "bed")).toBeNull();
	});

	it("tells what a cooked remedy cures from the rules of the server", () => {
		expect(curedByRemedy("hotSoup")).toBe("Soigne : Hypothermie · Soulage : Fiévreux (il reste : Malade)");
		expect(curedByRemedy("unheardOf")).toBeNull();
	});

	it("tells an affection made worse apart from the same one for longer", () => {
		expect(noticeCaption({
			sheet: FEVER, previousAffectionId: "sick"
		}, NOW)).toContain("Remplace : Malade");
		expect(noticeCaption({
			sheet: FEVER, previousAffectionId: "feverish"
		}, NOW)).toMatch(/^Durée prolongée\./u);
	});

	it("says how much of a loss or a gain comes from an affection or a blessing", () => {
		expect(extraDamageStory({
			affectionId: "feverish", amount: 4
		})).toContain("**4**");
		expect(extraDamageStory(undefined)).toBeNull();
		expect(moneyBlessingStory(8)).toContain("**8");
		expect(moneyBlessingStory(0)).toBeNull();
	});

	it("sums up what an affection does in a fight", () => {
		const text = fightAffection({
			affectionId: "feverish",
			startingState: {
				alterationId: "confused", outcome: "set"
			},
			backgroundEffects: [
				{
					effect: "healing", multiplier: 0.5
				}
			]
		}, AFFECTION_PERSPECTIVES.SELF);
		expect(text).toContain("vous commencerez le combat");
		expect(text).toContain("soins reçus -50 %");
		expect(text).not.toMatch(/\{\{|\$t\(/u);
	});

	it("explains why an affection or a debt refuses an action", () => {
		expect(commandRejectionMessage({
			type: "effect",
			currentEffectId: "scared",
			remainingTime: 0,
			affectionRefusal: {
				flag: "fearful", action: "rankedFight"
			}
		})).toContain("La peur vous empêche de lancer un combat classé.");
		expect(commandRejectionMessage({
			type: "debt", debt: 320
		})).toContain("320");
		expect(commandRejectionMessage({
			type: "effect", currentEffectId: "sleeping", remainingTime: HOUR_MS, exits: ["forcedWake"]
		})).toContain("Vous pouvez en sortir plus tôt depuis votre aventure.");
	});
});
