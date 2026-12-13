import {
	describe, expect, it
} from "vitest";
import { MissionUtils } from "../../src/utils/MissionUtils";
import { OnboardingConstants } from "../../../Lib/src/constants/OnboardingConstants";

describe("advice of the tutorial in the missions command", () => {
	it("tells how to spend a token while the campaign teaches it", () => {
		const advice = MissionUtils.formatOnboardingAdvice(2, "spendTokens", "fr");
		expect(advice.startsWith("\n")).toBe(true);
		expect(advice).toContain("**Avancer**");
	});

	it("says nothing for a mission without advice, after the tutorial, or for a finished campaign", () => {
		expect(MissionUtils.formatOnboardingAdvice(1, "commandMission", "fr")).toBe("");
		expect(MissionUtils.formatOnboardingAdvice(OnboardingConstants.CAMPAIGN_LENGTH + 1, "spendTokens", "fr")).toBe("");
		expect(MissionUtils.formatOnboardingAdvice(0, "spendTokens", "fr")).toBe("");
	});
});
