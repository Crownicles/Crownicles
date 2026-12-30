import { MaterialType } from "../types/MaterialType";
import { MaterialRarity } from "../types/MaterialRarity";

/**
 * What slows down the boat leaving the PVE island: each damage has its own texts, and any of them can come back
 */
export const SAIL_DAMAGES = [
	"seam",
	"tear",
	"frayedEdge",
	"oldPatch"
] as const;

export type SailDamage = typeof SAIL_DAMAGES[number];

export abstract class SailConstants {
	/** Cloth and thread, common enough to be spared */
	static readonly MATERIAL_TYPE = MaterialType.ROPE;

	static readonly MATERIAL_RARITY = MaterialRarity.COMMON;

	/** Number of materials needed to reinforce the sail, of one kind or several */
	static readonly MATERIAL_QUANTITY = 2;
}
