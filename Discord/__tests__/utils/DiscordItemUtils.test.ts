import {
	describe, expect, it
} from "vitest";
import { DiscordItemUtils } from "../../src/utils/DiscordItemUtils";
import { ItemNature } from "../../../Lib/src/constants/ItemConstants";
import { LANGUAGE } from "../../../Lib/src/Language";
import { COOKED_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";

describe("DiscordItemUtils.getObjectNatureDisplay", () => {
	it("shows a fight object power capped by the player stats instead of NaN (#4843)", () => {
		const display = DiscordItemUtils.getObjectNatureDisplay(ItemNature.SPEED, 87, 80, LANGUAGE.FRENCH);

		expect(display).not.toContain("NaN");
		expect(display).toContain("80 (🔒 87)");
	});

	it("groups the digits of an uncapped fight object power", () => {
		const display = DiscordItemUtils.getObjectNatureDisplay(ItemNature.ATTACK, 1234, 5000, LANGUAGE.FRENCH);

		expect(display).toMatch(/Attaque \+ 1\s234 /u);
	});

	it.each([LANGUAGE.ENGLISH, LANGUAGE.SPANISH])("keeps a capped fight object power readable in %s", lng => {
		expect(DiscordItemUtils.getObjectNatureDisplay(ItemNature.SPEED, 87, 80, lng)).toContain("80 (🔒 87)");
	});

	it.each([
		[LANGUAGE.ENGLISH, "1,234"],
		[LANGUAGE.GERMAN, "1.234"]
	])("groups the digits of an uncapped fight object power in %s", (lng, expected) => {
		const display = DiscordItemUtils.getObjectNatureDisplay(ItemNature.ATTACK, 1234, 5000, lng);

		expect(display).not.toContain("NaN");
		expect(display).toContain(`+ ${expected} `);
	});
});

describe("DiscordItemUtils.getValues", () => {
	const none = {
		baseValue: 0, upgradeValue: 0, maxValue: 25
	};

	it.each(LANGUAGE.LANGUAGES)("tells a stat above the cap of the player by what it is worth first, never struck out, in %s", lng => {
		const display = DiscordItemUtils.getValues(none, {
			baseValue: 70, upgradeValue: 5, maxValue: 25
		}, none, lng);

		expect(display).toBe("🛡️ 25 (🔒 75)");
	});

	it("tells a stat under the cap alone", () => {
		expect(DiscordItemUtils.getValues(none, {
			baseValue: 20, upgradeValue: 5, maxValue: 25
		}, none, LANGUAGE.FRENCH)).toBe("🛡️ 25");
	});
});

describe("DiscordItemUtils.getPotionNatureDisplay", () => {
	it.each(LANGUAGE.LANGUAGES)("keeps every remedy within the Discord drink menu description limit in %s", lng => {
		for (const remedy of Object.values(COOKED_REMEDIES)) {
			const display = DiscordItemUtils.getPotionNatureDisplay({
				nature: ItemNature.REMEDY, power: 0, remedy
			}, lng);
			expect(display.length, display).toBeLessThanOrEqual(100);
		}
	});

	it("tells the affections a remedy cures", () => {
		const display = DiscordItemUtils.getPotionNatureDisplay({
			nature: ItemNature.REMEDY, power: 0, remedy: COOKED_REMEDIES.MOON_INFUSION
		}, LANGUAGE.FRENCH);

		expect(display).toContain("Soigne :");
		expect(display).toContain("Ivre");
		expect(display).toContain("Étourdi");
		expect(display).not.toContain("Malade");
	});

	it("keeps the power of an ordinary potion", () => {
		expect(DiscordItemUtils.getPotionNatureDisplay({
			nature: ItemNature.HEALTH, power: 25
		}, LANGUAGE.FRENCH)).toContain("Vie + 25");
	});
});
