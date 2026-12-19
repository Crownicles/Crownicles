import { Effect } from "../src/types/Effect";
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { CrowniclesIcons } from "../src/CrowniclesIcons";
import {
	ALTERATION_REMEDIES, ALTERATION_SLOTS, COOKED_REMEDIES
} from "../src/constants/AlterationConstants";

const effects = Array.from(Effect.getAll());
const locales = ["fr"];

describe("Effect entries validation", () => {
  it("should have self and other entries for each effect in error.json for all locales", () => {
    for (const locale of locales) {
      const errorPath = path.resolve(import.meta.dirname, `../../Lang/${locale}/error.json`);
      const errorData = JSON.parse(fs.readFileSync(errorPath, "utf8"));
      const missing: string[] = [];
      for (const effect of effects) {
        // Skip effects that are not expected to have error entries
        if (effect.id === "none") continue;
        
        if (!errorData.effects[effect.id]) {
          missing.push(effect.id);
        } else {
          if (!('self' in errorData.effects[effect.id])) missing.push(effect.id + '.self');
          if (!('other' in errorData.effects[effect.id])) missing.push(effect.id + '.other');
        }
      }
      if (missing.length > 0) {
        throw new Error(`Effets manquants dans error.json (${locale}):\n` + missing.join(', '));
      }
    }
  });

  it("should have an entry for each effect in smallEvents.json interactOtherPlayers for all locales", () => {
    for (const locale of locales) {
      const sePath = path.resolve(import.meta.dirname, `../../Lang/${locale}/smallEvents.json`);
      if (!fs.existsSync(sePath)) continue;
      const seData = JSON.parse(fs.readFileSync(sePath, "utf8"));
      const missing: string[] = [];
      for (const effect of effects) {
        // Skip effects that are not expected to have interaction entries
        if (effect.id === "none" || effect.id === "notStarted" || effect.id === "dead" || effect.id === "fished") continue;
        
        if (!seData.interactOtherPlayers?.effect?.[effect.id]) {
          missing.push(effect.id);
        }
      }
      if (missing.length > 0) {
        throw new Error(`Effets manquants dans smallEvents.json interactOtherPlayers.effect (${locale}):\n` + missing.join(', '));
      }
    }
  });

  it("should have an icon entry for each effect in CrowniclesIcons.effects", () => {
    const missing: string[] = [];
    for (const effect of effects) {
      if (!CrowniclesIcons.effects[effect.id]) {
        missing.push(effect.id);
      }
    }
    if (missing.length > 0) {
      throw new Error(`Effets manquants dans CrowniclesIcons.effects: \n` + missing.join(', '));
    }
  });
});

describe("Alteration texts", () => {
  const models = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../Lang/fr/models.json"), "utf8"));
  const alterations = effects.filter(effect => effect.isActivity() || effect.isAffection());

  it("names every activity and every affection", () => {
    expect(alterations.filter(effect => !models.alterations.names[effect.id]).map(effect => effect.id)).toEqual([]);
  });

  it("tells the end of every alteration whose end is announced", () => {
    const announced = alterations.filter(effect => effect.announcesEnd);
    expect(announced.filter(effect => !models.alterations.ended.titles[effect.id] || !models.alterations.ended.descriptions[effect.id])
      .map(effect => effect.id)).toEqual([]);
  });

  it("tells in the history of the fights the starting state of every affection having one, set or avoided by the weapon", () => {
    const commands = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "../../Lang/fr/commands.json"), "utf8"));
    const texts = commands.fight.actions.affectionStartingState;
    const withStartingState = alterations.filter(effect => effect.effects.fight?.startingAlteration);
    expect(withStartingState.filter(effect => !texts.set[effect.id]).map(effect => effect.id)).toEqual([]);
    expect(withStartingState.filter(effect => effect.effects.softening?.protectsFromStartingAlteration && !texts.avoided[effect.id])
      .map(effect => effect.id)).toEqual([]);
  });
});

describe("Effect.getAffectionsCuredBy", () => {
	it("gives the affections listing a cooked remedy among their remedies, and nothing else", () => {
		const curedByMoonInfusion = Effect.getAffectionsCuredBy(COOKED_REMEDIES.MOON_INFUSION);

		expect(curedByMoonInfusion).toEqual(expect.arrayContaining([Effect.DRUNK, Effect.CONFOUNDED]));
		expect(curedByMoonInfusion).not.toContain(Effect.SICK);
		expect(curedByMoonInfusion.every(effect => effect.isAffection())).toBe(true);
	});

	it("gives every affection for a remedy curing them all", () => {
		expect(Effect.getAffectionsCuredBy(ALTERATION_REMEDIES.GUILD_BONUS)).toEqual(Effect.getAllOfSlot(ALTERATION_SLOTS.AFFECTION));
	});
});
