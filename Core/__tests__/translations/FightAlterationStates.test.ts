import {
	describe, expect, it
} from "vitest";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { FightAlterations } from "../../src/core/fights/actions/FightAlterations";

const LANG_DIRECTORY = join(__dirname, "../../../Lang");
const LANGUAGES = readdirSync(LANG_DIRECTORY, { withFileTypes: true })
	.filter(entry => entry.isDirectory() && entry.name.length === 2)
	.map(entry => entry.name);

/** The effect must hold on one line under a fighter, on a phone. */
const LONGEST_EFFECT = 48;

describe("states of the fighters", () => {
	it.each(LANGUAGES)("names every alteration and what it does in a few words (%s)", language => {
		const texts = JSON.parse(readFileSync(join(LANG_DIRECTORY, language, "models.json"), "utf8")).fight_actions;
		for (const alteration of Object.values(FightAlterations)) {
			expect(texts[alteration].stateName, alteration).toBeTruthy();
			expect(texts[alteration].stateSentence, alteration).toBeTruthy();
			expect(texts[alteration].stateEffect, alteration).toBeTruthy();
			expect(texts[alteration].stateEffect.length, alteration).toBeLessThanOrEqual(LONGEST_EFFECT);
		}
	});
});
