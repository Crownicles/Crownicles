import {
	describe, expect, it
} from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { GuildRecruitmentConstants } from "../../src/constants/GuildRecruitmentConstants";
import {
	GUILD_JOIN_ERRORS, GUILD_RECRUITMENT_ERRORS
} from "../../src/types/GuildRecruitment";
import { LANG_DIR } from "../translations/langDirectory";

type RecruitmentTranslations = {
	guildJoin: {
		blockers: Record<string, string>; errors: Record<string, string>;
	};
	guildRecruitment: { errors: Record<string, string> };
};

// Discord accepts neither a select menu nor a list of option choices longer than this
const DISCORD_CHOICE_LIMIT = 25;

describe("GuildRecruitmentConstants", () => {
	it.each([0, 500, 1_000_000])("accepts the proposed minimum score %d", score => {
		expect(GuildRecruitmentConstants.isMinScoreStep(score)).toBe(true);
	});

	it.each([-500, 1, 501, 2_000_000, Number.NaN])("refuses the minimum score %d, which is never proposed", score => {
		expect(GuildRecruitmentConstants.isMinScoreStep(score)).toBe(false);
	});

	it("proposes ever higher minimum scores, starting by letting everyone in", () => {
		const steps: number[] = [...GuildRecruitmentConstants.MIN_SCORE_STEPS];

		expect(steps[0]).toBe(0);
		expect([...new Set(steps)].sort((a, b) => a - b)).toEqual(steps);
	});

	it("fits the choices in the menus of Discord", () => {
		expect(GuildRecruitmentConstants.MIN_SCORE_STEPS.length).toBeLessThanOrEqual(DISCORD_CHOICE_LIMIT);
		expect(GuildRecruitmentConstants.LIST_LIMIT).toBeLessThanOrEqual(DISCORD_CHOICE_LIMIT);
	});
});

// The keys are built from the codes Core sends, so nothing else notices a code left without its text
describe.each(["fr", "en"])("guild recruitment refusals in %s", language => {
	const translations = JSON.parse(readFileSync(join(LANG_DIR, language, "commands.json"), "utf8")) as RecruitmentTranslations;

	it("explains every refusal and every closed guild", () => {
		expect(Object.keys(translations.guildJoin.errors).sort()).toEqual(Object.values(GUILD_JOIN_ERRORS).sort());
		expect(Object.keys(translations.guildRecruitment.errors).sort()).toEqual(Object.values(GUILD_RECRUITMENT_ERRORS).sort());
		expect(Object.keys(translations.guildJoin.blockers).sort()).toEqual([GUILD_JOIN_ERRORS.FULL, GUILD_JOIN_ERRORS.MIN_SCORE].sort());
	});
});
