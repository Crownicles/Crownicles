import {describe, expect, it} from "vitest";
import {HelpConstants} from "../../src/constants/HelpConstants";
import {LANGUAGE} from "../../src/Language";

describe("Fight help image", () => {
	it("uses the image of the player's language when it is published", () => {
		expect(HelpConstants.getFightHelpImageUrl(LANGUAGE.PORTUGUESE)).toContain("/fighthelp/pt/");
	});

	it("falls back on the default language when the player's language has no image", () => {
		expect(HelpConstants.getFightHelpImageUrl(LANGUAGE.INDONESIAN)).toContain(`/fighthelp/${LANGUAGE.DEFAULT_LANGUAGE}/`);
	});
});
