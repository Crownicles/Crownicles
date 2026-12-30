import { ItemNature } from "../constants/ItemConstants";
import { CookedRemedy } from "../constants/AlterationConstants";

export interface SupportItemDetails {
	id: number;
	rarity: number;
	nature: ItemNature;
	power: number;
	maxPower: number;
	itemCategory: number;
	usages?: number;
	maxUsages?: number;

	// Remedy potions only: the cooked remedy it is, telling the affections it cures
	remedy?: CookedRemedy;
}
