import {
	describe, expect, it
} from "vitest";
import {
	HOME_UPGRADE_CHANGES, homeUpgradeChanges
} from "../../src/utils/HomeUpgradeChanges";
import { HomeFeatures } from "../../src/types/HomeFeatures";
import { ItemRarity } from "../../src/constants/ItemConstants";

const NO_SLOTS = {
	weapon: 0, armor: 0, object: 0, potion: 0
};
const ONE_WEAPON_SLOT = {
	...NO_SLOTS, weapon: 1
};

function features(overrides: Partial<HomeFeatures> = {}): HomeFeatures {
	return {
		chestSlots: NO_SLOTS,
		inventoryBonus: NO_SLOTS,
		upgradeItemMaximumRarity: ItemRarity.BASIC,
		bedHealthRegeneration: 10,
		gardenPlots: 0,
		gardenEarthQuality: 0,
		cookingSlots: 0,
		...overrides
	} as HomeFeatures;
}

describe("homeUpgradeChanges", () => {
	it("says nothing of an upgrade that changes nothing", () => {
		expect(homeUpgradeChanges(features(), features())).toEqual([]);
	});

	it("announces as new what the previous home did not have", () => {
		expect(homeUpgradeChanges(features(), features({
			chestSlots: ONE_WEAPON_SLOT,
			upgradeItemMaximumRarity: ItemRarity.RARE,
			gardenPlots: 1,
			cookingSlots: 1
		}))).toEqual([
			HOME_UPGRADE_CHANGES.CHEST,
			HOME_UPGRADE_CHANGES.UPGRADE_ITEM_STATION,
			HOME_UPGRADE_CHANGES.GARDEN,
			HOME_UPGRADE_CHANGES.COOKING_STATION
		]);
	});

	it("announces as better what the previous home already had", () => {
		expect(homeUpgradeChanges(features({
			chestSlots: ONE_WEAPON_SLOT,
			upgradeItemMaximumRarity: ItemRarity.COMMON,
			gardenPlots: 1,
			cookingSlots: 1
		}), features({
			chestSlots: {
				...ONE_WEAPON_SLOT, potion: 1
			},
			inventoryBonus: ONE_WEAPON_SLOT,
			upgradeItemMaximumRarity: ItemRarity.RARE,
			bedHealthRegeneration: 20,
			gardenPlots: 2,
			gardenEarthQuality: 1,
			cookingSlots: 2
		}))).toEqual([
			HOME_UPGRADE_CHANGES.BIGGER_CHEST,
			HOME_UPGRADE_CHANGES.INVENTORY_BONUS,
			HOME_UPGRADE_CHANGES.BETTER_UPGRADE_ITEM_STATION,
			HOME_UPGRADE_CHANGES.BETTER_BED,
			HOME_UPGRADE_CHANGES.BIGGER_GARDEN,
			HOME_UPGRADE_CHANGES.BETTER_GARDEN_EARTH,
			HOME_UPGRADE_CHANGES.BETTER_COOKING_STATION
		]);
	});
});
