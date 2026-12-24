import Player from "../../core/database/game/models/Player";
import {
	EquippedMainItem, PlayerActiveObjects
} from "../../core/database/game/models/PlayerActiveObjects";
import { looksHeavilyArmored } from "../../core/utils/ShownGearUtils";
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
	HEAVY_ARMOR: "heavyArmor",

	// Nothing heavy on the player: they slip, climb and swim where an armor would hold them back
	LIGHT: "light"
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

const EQUIPMENT_CHECKS: Record<OutcomeEquipment, (player: Player, playerActiveObjects: PlayerActiveObjects) => boolean> = {
	[OUTCOME_EQUIPMENT.WEAPON]: (_player, { weapon }) => (weapon?.item.id ?? ItemConstants.BARE_HANDS_ID) !== ItemConstants.BARE_HANDS_ID,
	[OUTCOME_EQUIPMENT.HEAVY_ARMOR]: looksHeavilyArmored,
	[OUTCOME_EQUIPMENT.LIGHT]: (player, playerActiveObjects) => !looksHeavilyArmored(player, playerActiveObjects)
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
