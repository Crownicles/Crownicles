import Player from "../../core/database/game/models/Player";
import { PlayerActiveObjects } from "../../core/database/game/models/PlayerActiveObjects";
import { ClassDataController } from "../Class";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";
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
