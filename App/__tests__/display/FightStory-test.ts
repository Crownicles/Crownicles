import {
	fightConsequences, fightNarrative
} from "@/src/display/Fight";
import { i18n } from "@/src/translations/i18n";

type Entry = Parameters<typeof fightNarrative>[0];

function strike(status: string): Entry {
	return {
		fighter: {
			isSelf: true, name: "Aster"
		},
		fightActionId: "simpleAttack",
		status
	} as Entry;
}

describe("the story of an attack", () => {
	it.each([
		"normal",
		"critical",
		"missed"
	])("fills every blank of a %s one, whichever phrase is drawn", status => {
		const phrases = i18n.tArray(`commands:fight.actions.attacksResults.${status}`).length;
		for (let seed = 0; seed < phrases; seed++) {
			const story = fightNarrative(strike(status), seed);
			expect(story).toMatch(/attaque simple/iu);
			expect(story).not.toMatch(/\{\{|  /u);
		}
	});
});

describe("the story of an alteration", () => {
	it.each([
		true,
		false
	])("tells its line and what its bearer suffers, player or not (player: %s)", isSelf => {
		const entry = {
			fighter: {
				isSelf, name: "Aster"
			},
			fightActionId: "burned",
			status: "active",
			fightActionEffectDealt: { damages: 17 }
		} as Entry;
		expect(fightNarrative(entry)).toMatch(/Aster.*souffre de sa brûlure/u);
		expect(fightConsequences(entry).map(({ text }) => text.trim())).toEqual(["`Dégâts reçus : 17`"]);
	});
});
