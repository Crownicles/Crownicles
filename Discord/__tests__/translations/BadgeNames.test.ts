import {
	describe, expect, it
} from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { DiscordConstants } from "../../src/DiscordConstants";
import { LANGUAGE } from "../../../Lib/src/Language";

/** Discord refuses a longer option in a select menu: /givebadge lists the badges in one */
describe("names of the badges", () => {
	it.each(LANGUAGE.LANGUAGES)("fit in the menu of /givebadge in %s", language => {
		const { profile } = JSON.parse(readFileSync(join(__dirname, `../../../Lang/${language}/commands.json`), "utf-8")) as {
			profile: { badges: Record<string, string> };
		};

		const names = Object.entries(profile.badges);
		expect(names.length).toBeGreaterThan(0);
		expect(names.filter(([, name]) => name.length > DiscordConstants.MAX_SELECT_OPTION_LABEL_LENGTH)).toEqual([]);
	});
});
