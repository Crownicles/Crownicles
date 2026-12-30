import {
	describe, expect, it
} from "vitest";
import Player from "../../../src/core/database/game/models/Player";
import { PlayerActiveObjects } from "../../../src/core/database/game/models/PlayerActiveObjects";
import { getShownGear } from "../../../src/core/utils/ShownGearUtils";
import { ArmorDataController } from "../../../src/data/Armor";
import { WeaponDataController } from "../../../src/data/Weapon";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";
import {
	ARMOR_LOOKS, WEAPON_LOOKS
} from "../../../../Lib/src/types/ShownGear";

const {
	MYSTIC_MAGE, TANK
} = ClassConstants.CLASSES_ID;

function gearOf(weaponId: number, armorId: number, classId: number): ReturnType<typeof getShownGear> {
	return getShownGear({ class: classId } as Player, {
		weapon: { item: WeaponDataController.instance.getById(weaponId) },
		armor: { item: ArmorDataController.instance.getById(armorId) }
	} as PlayerActiveObjects);
}

describe("weapon told by the small events", () => {
	it.each([
		["bare hands", 0, WEAPON_LOOKS.BARE_HANDS],
		["a boxing glove", 30, WEAPON_LOOKS.BARE_HANDS],
		["an iron sword", 36, WEAPON_LOOKS.BLADE],
		["a war hammer", 28, WEAPON_LOOKS.BLUNT],
		["a brick, which strikes more than it flies", 54, WEAPON_LOOKS.BLUNT],
		["a bow", 22, WEAPON_LOOKS.RANGED],
		["a banana", 45, WEAPON_LOOKS.ODD]
	])("%s", (_name, weaponId, look) => {
		expect(gearOf(weaponId, 0, MYSTIC_MAGE).weapon).toBe(look);
	});
});

describe("protection told by the small events", () => {
	it.each([
		["the shield of a mage", 13, MYSTIC_MAGE, ARMOR_LOOKS.SHIELD],
		["the shield of a tank, before the armor of the class", 13, TANK, ARMOR_LOOKS.SHIELD],
		["a robe", 96, MYSTIC_MAGE, ARMOR_LOOKS.CLOTHES],
		["a robe on a tank", 96, TANK, ARMOR_LOOKS.CLOTHES],
		["a heavy armor", 99, MYSTIC_MAGE, ARMOR_LOOKS.HEAVY_ARMOR],
		["the armor of the class, without item", 0, TANK, ARMOR_LOOKS.HEAVY_ARMOR],
		["nothing", 0, MYSTIC_MAGE, ARMOR_LOOKS.NONE],
		["a human rights convention", 37, MYSTIC_MAGE, ARMOR_LOOKS.ODD]
	])("%s", (_name, armorId, classId, look) => {
		expect(gearOf(0, armorId, classId).armor).toBe(look);
	});
});
