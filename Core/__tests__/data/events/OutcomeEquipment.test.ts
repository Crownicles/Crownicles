import {
	describe, expect, it
} from "vitest";
import Player from "../../../src/core/database/game/models/Player";
import { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import { ArmorDataController } from "../../../src/data/Armor";
import { WeaponDataController } from "../../../src/data/Weapon";
import {
	isEquipmentCarried, OUTCOME_EQUIPMENT, OutcomeEquipment
} from "../../../src/data/events/OutcomeEquipment";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";

const {
	MYSTIC_MAGE, IMPENETRABLE_TANK, LUMINOUS_PALADIN
} = ClassConstants.CLASSES_ID;
const BESKAR_ARMOR = 99;
const ULTIMATE_SHIELD = 13;
const ARCHMAGE_ROBE = 96;
const NO_ARMOR = 0;

function carries(asked: OutcomeEquipment, classId: number, items: {
	armor?: number; weapon?: number;
}): boolean {
	return isEquipmentCarried([asked], { class: classId } as Player, {
		armor: { item: ArmorDataController.instance.getById(items.armor ?? NO_ARMOR) },
		weapon: { item: WeaponDataController.instance.getById(items.weapon ?? 0) }
	} as PlayerActiveObjects);
}

describe("heavy armor told by an outcome", () => {
	it.each([
		["a mage behind a shield, whatever their defense", MYSTIC_MAGE, ULTIMATE_SHIELD, false],
		["a mage in a robe", MYSTIC_MAGE, ARCHMAGE_ROBE, false],
		["a mage who really wears a heavy armor", MYSTIC_MAGE, BESKAR_ARMOR, true],
		["a tank carrying a shield over their armor", IMPENETRABLE_TANK, ULTIMATE_SHIELD, true],
		["a tank with nothing in the armor slot", IMPENETRABLE_TANK, NO_ARMOR, true],
		["a paladin who swapped their armor for a robe", LUMINOUS_PALADIN, ARCHMAGE_ROBE, false]
	])("for %s", (_who, classId, armor, expected) => {
		expect(carries(OUTCOME_EQUIPMENT.HEAVY_ARMOR, classId, { armor })).toBe(expected);
		expect(carries(OUTCOME_EQUIPMENT.LIGHT, classId, { armor })).toBe(!expected);
	});
});

describe("weapon told by an outcome", () => {
	it("is not the bare hands of the player", () => {
		expect(carries(OUTCOME_EQUIPMENT.WEAPON, IMPENETRABLE_TANK, { weapon: 0 })).toBe(false);
		expect(carries(OUTCOME_EQUIPMENT.WEAPON, MYSTIC_MAGE, { weapon: 36 })).toBe(true);
	});
});

describe("equipment asked by an outcome", () => {
	it("is carried in full, or not asked at all", () => {
		expect(isEquipmentCarried([], { class: MYSTIC_MAGE } as Player, {} as PlayerActiveObjects)).toBe(true);
		expect(isEquipmentCarried([OUTCOME_EQUIPMENT.WEAPON, OUTCOME_EQUIPMENT.HEAVY_ARMOR], { class: IMPENETRABLE_TANK } as Player, {
			armor: { item: ArmorDataController.instance.getById(BESKAR_ARMOR) },
			weapon: { item: WeaponDataController.instance.getById(0) }
		} as PlayerActiveObjects)).toBe(false);
	});
});
