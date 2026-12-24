import Player from "../database/game/models/Player";
import { PlayerActiveObjects } from "../database/game/models/PlayerActiveObjects";
import { ClassDataController } from "../../data/Class";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";
import { ItemConstants } from "../../../../Lib/src/constants/ItemConstants";
import {
	ARMOR_LOOKS, ArmorLook, ShownGear, WEAPON_LOOKS, WeaponLook
} from "../../../../Lib/src/types/ShownGear";

/**
 * Look of the weapons by tag, the first tag of the weapon found here counts
 */
const LOOK_OF_WEAPON_TAGS: readonly [string, WeaponLook][] = [
	[ItemConstants.TAGS.FIST, WEAPON_LOOKS.BARE_HANDS],
	[ItemConstants.TAGS.BLADE, WEAPON_LOOKS.BLADE],
	[ItemConstants.TAGS.BLUNT, WEAPON_LOOKS.BLUNT],
	[ItemConstants.TAGS.RANGED, WEAPON_LOOKS.RANGED]
];

/**
 * Look of the protections by tag, the first tag of the item found here counts
 */
const LOOK_OF_ARMOR_TAGS: readonly [string, ArmorLook][] = [
	[ItemConstants.TAGS.SHIELD, ARMOR_LOOKS.SHIELD],
	[ItemConstants.TAGS.HEAVY_ARMOR, ARMOR_LOOKS.HEAVY_ARMOR],
	[ItemConstants.TAGS.LIGHT_CLOTHING, ARMOR_LOOKS.CLOTHES]
];

function lookOfTags<T>(looks: readonly [string, T][], tags: readonly string[]): T | undefined {
	return looks.find(([tag]) => tags.includes(tag))?.[1];
}

/**
 * Whether the class of the player is pictured in a heavy armor, whatever fills their armor slot
 */
function hasArmoredClass(player: Player): boolean {
	return ClassDataController.instance.getById(player.class)?.tags?.includes(ClassConstants.TAGS.ARMORED) ?? false;
}

function getWeaponLook({ weapon }: PlayerActiveObjects): WeaponLook {
	if ((weapon?.item.id ?? ItemConstants.BARE_HANDS_ID) === ItemConstants.BARE_HANDS_ID) {
		return WEAPON_LOOKS.BARE_HANDS;
	}
	return lookOfTags(LOOK_OF_WEAPON_TAGS, weapon.item.tags ?? []) ?? WEAPON_LOOKS.ODD;
}

function getArmorLook(player: Player, { armor }: PlayerActiveObjects): ArmorLook {
	const look = lookOfTags(LOOK_OF_ARMOR_TAGS, armor?.item.tags ?? []);
	if (look) {
		return look;
	}
	if (hasArmoredClass(player)) {
		return ARMOR_LOOKS.HEAVY_ARMOR;
	}
	return (armor?.item.id ?? ItemConstants.NO_ARMOR_ID) === ItemConstants.NO_ARMOR_ID ? ARMOR_LOOKS.NONE : ARMOR_LOOKS.ODD;
}

/**
 * The equipment of the player as the texts tell it
 * @param player
 * @param playerActiveObjects
 */
export function getShownGear(player: Player, playerActiveObjects: PlayerActiveObjects): ShownGear {
	return {
		weapon: getWeaponLook(playerActiveObjects),
		armor: getArmorLook(player, playerActiveObjects)
	};
}

/**
 * Whether the player is pictured in a heavy armor: they wear one, or their class does and they did not swap it for clothes.
 * An armored class carries its shield over its armor
 * @param player
 * @param playerActiveObjects
 */
export function looksHeavilyArmored(player: Player, playerActiveObjects: PlayerActiveObjects): boolean {
	const look = getArmorLook(player, playerActiveObjects);
	return look === ARMOR_LOOKS.HEAVY_ARMOR || look === ARMOR_LOOKS.SHIELD && hasArmoredClass(player);
}
