import { fightNarrative } from "@/src/display/Fight";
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
