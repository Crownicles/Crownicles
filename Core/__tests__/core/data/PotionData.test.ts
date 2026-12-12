import {
	describe, expect, it, vi
} from "vitest";
import { readdirSync, readFileSync } from "fs";
import { resolve } from "path";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import {
	Potion, PotionDataController
} from "../../../src/data/Potion";
import {
	ItemCategory, ItemNature, ItemRarity
} from "../../../../Lib/src/constants/ItemConstants";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { COOKED_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";

/**
 * ItemNature enum values for reference:
 * NONE = 0, HEALTH = 1, SPEED = 2, ATTACK = 3, DEFENSE = 4,
 * TIME_SPEEDUP = 5, MONEY = 6, ENERGY = 7
 */
const FIGHT_ITEM_NATURES = [2, 3, 4]; // SPEED, ATTACK, DEFENSE

interface PotionData {
	rarity: number;
	power: number;
	nature: number;
	usages?: number;
	fallbackEmote?: string;
}

function createPotion(nature: ItemNature, usages?: number): Potion {
	return Object.assign(new Potion(), {
		id: 1,
		rarity: 1,
		power: 10,
		nature,
		...(usages === undefined ? {} : { usages })
	});
}

describe("Potion Data Validation", () => {
	const potionsPath = resolve(__dirname, "../../../resources/potions");

	it("should have an icon for every potion", () => {
		const potionIds = readdirSync(potionsPath)
			.filter(file => file.endsWith(".json"))
			.map(file => file.replace(".json", ""));
		const potionsWithoutIcon = potionIds.filter(potionId => !CrowniclesIcons.potions[potionId]);

		expect(potionsWithoutIcon).toEqual([]);
	});

	it("should have usages defined for all combat potions", () => {
		const potionFiles = readdirSync(potionsPath).filter(file => file.endsWith(".json"));
		const potionsWithoutUsages: string[] = [];

		for (const file of potionFiles) {
			const potionData: PotionData = JSON.parse(
				readFileSync(resolve(potionsPath, file), "utf8")
			);

			// Check if this is a combat potion (SPEED, ATTACK, or DEFENSE)
			if (FIGHT_ITEM_NATURES.includes(potionData.nature)) {
				// Combat potions must have usages defined and be at least 1
				if (potionData.usages === undefined || potionData.usages < 1) {
					potionsWithoutUsages.push(`${file} (nature: ${potionData.nature})`);
				}
			}
		}

		if (potionsWithoutUsages.length > 0) {
			const errorMessage = `The following combat potions are missing the 'usages' property:\n` +
				potionsWithoutUsages.map(p => `  - ${p}`).join("\n") +
				`\n\nCombat potions (SPEED=2, ATTACK=3, DEFENSE=4) must have 'usages' defined.`;

			expect(potionsWithoutUsages, errorMessage).toHaveLength(0);
		}

		// Verify we actually tested some potions
		expect(potionFiles.length).toBeGreaterThan(0);
	});

	it("should have reasonable usage values for combat potions", () => {
		const potionFiles = readdirSync(potionsPath).filter(file => file.endsWith(".json"));
		const invalidUsages: string[] = [];
		const MAX_REASONABLE_USAGES = 15;

		for (const file of potionFiles) {
			const potionData: PotionData = JSON.parse(
				readFileSync(resolve(potionsPath, file), "utf8")
			);

			// Only check combat potions
			if (FIGHT_ITEM_NATURES.includes(potionData.nature) && potionData.usages !== undefined) {
				if (potionData.usages > MAX_REASONABLE_USAGES) {
					invalidUsages.push(`${file}: usages=${potionData.usages} (max expected: ${MAX_REASONABLE_USAGES})`);
				}
			}
		}

		if (invalidUsages.length > 0) {
			const errorMessage = `The following potions have unusually high usage values:\n` +
				invalidUsages.map(p => `  - ${p}`).join("\n");

			expect(invalidUsages, errorMessage).toHaveLength(0);
		}
	});

	it("includes current and maximum usages in combat potion display packets", () => {
		const potion = createPotion(ItemNature.ATTACK, 4);

		expect(potion.getDisplayPacket(undefined, 2)).toMatchObject({
			usages: 2,
			maxUsages: 4
		});
		expect(potion.getDisplayPacket()).toMatchObject({
			usages: 4,
			maxUsages: 4
		});
	});

	it("should have one potion of the remedy nature for each cooked remedy, and no remedy among the other natures", () => {
		const potions = PotionDataController.instance.getAllValues();

		for (const remedy of Object.values(COOKED_REMEDIES)) {
			const remedyPotions = potions.filter(potion => potion.remedy === remedy);
			expect(remedyPotions, remedy).toHaveLength(1);
			expect(remedyPotions[0].nature, remedy).toBe(ItemNature.REMEDY);
		}
		expect(potions.filter(potion => potion.nature === ItemNature.REMEDY && !potion.isRemedy())).toEqual([]);
	});

	it("should make the remedies epic and the crystal ointment legendary", () => {
		const rarityOf = (remedy: typeof COOKED_REMEDIES[keyof typeof COOKED_REMEDIES]): number | undefined =>
			PotionDataController.instance.getRemedyPotion(remedy)?.rarity;

		expect(rarityOf(COOKED_REMEDIES.CRYSTAL_OINTMENT)).toBe(ItemRarity.LEGENDARY);
		for (const remedy of Object.values(COOKED_REMEDIES).filter(remedy => remedy !== COOKED_REMEDIES.CRYSTAL_OINTMENT)) {
			expect(rarityOf(remedy), remedy).toBe(ItemRarity.EPIC);
		}
	});

	it("keeps the remedies out of the merchants met on the roads", () => {
		const remedies = PotionDataController.instance.getAllValues().filter(potion => potion.isRemedy());

		expect(remedies.length).toBeGreaterThan(0);
		expect(remedies.every(remedy => remedy.rarity > SmallEventConstants.SHOP.MAX_RARITY)).toBe(true);
		expect(SmallEventConstants.EPIC_ITEM_SHOP.ITEM_CATEGORIES).not.toContain(ItemCategory.POTION);
	});

	it("tells the remedy of a remedy potion in its display packet only", () => {
		const herbalTea = PotionDataController.instance.getRemedyPotion(COOKED_REMEDIES.HERBAL_TEA);

		expect(herbalTea?.getDisplayPacket()).toMatchObject({ remedy: COOKED_REMEDIES.HERBAL_TEA });
		expect(createPotion(ItemNature.HEALTH).getDisplayPacket()).not.toHaveProperty("remedy");
	});

	it("never sells a remedy as the potion of the day, nor the potion of the day before", () => {
		const pick = vi.spyOn(RandomUtils.crowniclesRandom, "pick");

		PotionDataController.instance.randomShopPotion(1);

		const candidates = pick.mock.calls[0][0] as Potion[];
		pick.mockRestore();
		expect(candidates.length).toBeGreaterThan(0);
		expect(candidates.filter(potion => potion.isRemedy())).toEqual([]);
		expect(candidates.every(potion => potion.nature !== ItemNature.NONE && potion.rarity < ItemRarity.LEGENDARY)).toBe(true);
		expect(candidates.map(potion => potion.id)).not.toContain(1);
	});

	it("omits usages from non-combat potion display packets", () => {
		const displayPacket = createPotion(ItemNature.HEALTH).getDisplayPacket();

		expect(displayPacket).not.toHaveProperty("usages");
		expect(displayPacket).not.toHaveProperty("maxUsages");
	});
});
