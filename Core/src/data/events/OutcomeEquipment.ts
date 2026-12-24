import Player from "../../core/database/game/models/Player";
import {
	EquippedMainItem, PlayerActiveObjects
} from "../../core/database/game/models/PlayerActiveObjects";
import { ClassDataController } from "../Class";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import {
	isRangeValid, OutcomeRange
} from "./OutcomeRange";
import type { OutcomeRequirements } from "./OutcomeRequirements";
import { ItemConstants } from "../../../../Lib/src/constants/ItemConstants";

/**
 * Equipment the text of an outcome can tell the player carries. The fight stats do not tell it: a potion alone may give
 * a mage the defense of a tank
 */
export const OUTCOME_EQUIPMENT = {
	// The player fights with something in their hands
	WEAPON: "weapon",

	// The player is pictured in a heavy armor
	HEAVY_ARMOR: "heavyArmor"
} as const;

export type OutcomeEquipment = typeof OUTCOME_EQUIPMENT[keyof typeof OUTCOME_EQUIPMENT];

/**
 * Enchantment carried by one of the player's equipped weapon and armor
 */
export type OutcomeEnchantmentRequirement = {
	slot?: "weapon" | "armor";
	types?: string[];
	kinds?: string[];
	level?: OutcomeRange;
};

/**
 * Whether the player is pictured in a heavy armor: they wear one, or their class does and they did not swap it for clothes.
 * The armor slot also holds shields and odd objects, which an armored class carries over its armor
 */
function looksHeavilyArmored(player: Player, playerActiveObjects: PlayerActiveObjects): boolean {
	const tags = playerActiveObjects.armor?.item.tags ?? [];
	if (tags.includes(ItemConstants.TAGS.HEAVY_ARMOR)) {
		return true;
	}
	return !tags.includes(ItemConstants.TAGS.LIGHT_CLOTHING)
		&& (ClassDataController.instance.getById(player.class)?.tags ?? []).includes(ClassConstants.TAGS.ARMORED);
}

const EQUIPMENT_CHECKS: Record<OutcomeEquipment, (player: Player, playerActiveObjects: PlayerActiveObjects) => boolean> = {
	[OUTCOME_EQUIPMENT.WEAPON]: (_player, { weapon }) => (weapon?.item.id ?? ItemConstants.BARE_HANDS_ID) !== ItemConstants.BARE_HANDS_ID,
	[OUTCOME_EQUIPMENT.HEAVY_ARMOR]: looksHeavilyArmored
};

/**
 * Whether the player carries every equipment the outcome tells
 * @param equipment - The equipment the outcome asks for
 * @param player
 * @param playerActiveObjects
 */
export function isEquipmentCarried(equipment: readonly OutcomeEquipment[], player: Player, playerActiveObjects: PlayerActiveObjects): boolean {
	return equipment.every(asked => EQUIPMENT_CHECKS[asked](player, playerActiveObjects));
}

/**
 * Check if an equipped item carries an enchantment matching every filter of the requirement
 */
function isItemEnchantmentMatching(item: EquippedMainItem | undefined, requirement: OutcomeEnchantmentRequirement): boolean {
	const enchantment = item?.itemEnchantmentId ? ItemEnchantment.getById(item.itemEnchantmentId) : null;
	if (!enchantment) {
		return false;
	}
	const isTypeAllowed = !requirement.types || requirement.types.includes(enchantment.kind.type.id);
	const isKindAllowed = !requirement.kinds || requirement.kinds.includes(enchantment.kind.id);
	return isTypeAllowed && isKindAllowed && isRangeValid(requirement.level, enchantment.level);
}

/**
 * Check if one of the player's equipped weapon and armor carries an enchantment matching the requirement
 * @param requirement - The required slot, enchantment types, kinds and level
 * @param playerActiveObjects - The player's active objects
 */
function isEnchantmentValid(requirement: OutcomeEnchantmentRequirement | undefined, playerActiveObjects: PlayerActiveObjects): boolean {
	if (!requirement) {
		return true;
	}

	const equipped: (EquippedMainItem | undefined)[] = requirement.slot
		? [playerActiveObjects[requirement.slot]]
		: [playerActiveObjects.weapon, playerActiveObjects.armor];
	return equipped.some(item => isItemEnchantmentMatching(item, requirement));
}

/**
 * Check the requirements read from the equipped weapon and armor: what the text tells, enchantments and weapon tags
 */
export function areEquipmentRequirementsValid(req: OutcomeRequirements, player: Player, playerActiveObjects: PlayerActiveObjects): boolean {
	return isEnchantmentValid(req.enchantment, playerActiveObjects)
		&& isEquipmentCarried(req.equipment ?? [], player, playerActiveObjects)
		&& (!req.weaponTags || req.weaponTags.some(tag => playerActiveObjects.weapon?.item.tags?.includes(tag)));
}
