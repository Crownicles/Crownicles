import {describe, expect, it} from "vitest";
import * as path from "node:path";
import * as fs from "node:fs";
import {LANG_DIR} from "./langDirectory";
import {StringConstants} from "../../src/constants/StringConstants";

describe("Grammatical gender of the pet names", () => {
	const locales = fs.readdirSync(LANG_DIR).filter(entry => fs.statSync(path.join(LANG_DIR, entry)).isDirectory());

	it.each(locales)("%s should have a gender for each pet name", locale => {
		const {pets, petNameGenders} = JSON.parse(fs.readFileSync(path.join(LANG_DIR, locale, "models.json"), "utf-8"));
		const genders: unknown[] = [StringConstants.SEX.MALE.long, StringConstants.SEX.FEMALE.long];
		expect(Object.keys(petNameGenders).sort()).toEqual(Object.keys(pets).sort());
		expect(Object.values(petNameGenders).filter(gender => !genders.includes(gender))).toEqual([]);
	});

	it("de should use texts that do not depend on the gender, as it has a neuter one (das Kaninchen)", () => {
		const {findPet, fightPet, pet} = JSON.parse(fs.readFileSync(path.join(LANG_DIR, "de", "smallEvents.json"), "utf-8"));
		for (const key of ["food", "noFood", "givePetPlayer", "givePetGuild"]) {
			expect(findPet[`${key}_m`]).toEqual(findPet[`${key}_f`]);
		}
		expect(fightPet.intro_male).toEqual(fightPet.intro_female);
		expect(pet.randomAnimal_m).toBe(pet.randomAnimal_f);
	});
});
