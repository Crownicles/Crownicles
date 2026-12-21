import {
	ItemCategory, ItemNature, ItemRarity
} from "../../../Lib/src/constants/ItemConstants";
import { ItemDataController } from "./DataController";
import { SupportItem } from "./SupportItem";
import { RandomUtils } from "../../../Lib/src/utils/RandomUtils";
import { SupportItemDetails } from "../../../Lib/src/types/SupportItemDetails";
import {
	NO_STAT_COMPARISON, StatValues
} from "../../../Lib/src/types/StatValues";
import { CookedRemedy } from "../../../Lib/src/constants/AlterationConstants";

export class Potion extends SupportItem {
	categoryName = "potions";

	public readonly usages!: number;

	// Remedy potions only: the cooked remedy it is, curing the affections listing it in their remedies
	public readonly remedy?: CookedRemedy;

	public getCategory(): ItemCategory {
		return ItemCategory.POTION;
	}

	/**
	 * Whether the potion can be the potion of the day of the shops: never a potion without effect, a legendary or
	 * better one, nor a remedy
	 */
	public isSoldInShops(): boolean {
		return this.nature !== ItemNature.NONE
			&& this.rarity < ItemRarity.LEGENDARY
			&& !this.isRemedy();
	}

	public isRemedy(): this is RemedyPotion {
		return this.remedy !== undefined;
	}

	public isFightPotion(): boolean {
		return this.getSpeed() !== 0 || this.getAttack() !== 0
			|| this.getDefense() !== 0;
	}

	public getItemAddedValue(): number {
		return this.power;
	}

	public getDisplayPacket(_maxStatsValue: StatValues = NO_STAT_COMPARISON, itemUsages?: number): SupportItemDetails {
		const maxUsages = this.isFightPotion() ? this.usages || 1 : undefined;
		return {
			itemCategory: this.getCategory(),
			maxPower: this.power,
			nature: this.nature,
			power: this.power,
			rarity: this.rarity,
			id: this.id,
			...this.remedy ? { remedy: this.remedy } : {},
			...maxUsages === undefined
				? {}
				: {
					usages: itemUsages ?? maxUsages,
					maxUsages
				}
		};
	}
}

/**
 * A potion curing an affection: its nature is the remedy one (checked by the data tests)
 */
export type RemedyPotion = Potion & { readonly remedy: CookedRemedy };

export class PotionDataController extends ItemDataController<Potion> {
	static readonly instance: PotionDataController = new PotionDataController("potions");

	newInstance(): Potion {
		return new Potion();
	}

	public randomItem(nature: number, rarity: number): Potion {
		const candidates = this.getValuesArray()
			.filter(item => item.nature === nature && item.rarity === rarity);
		if (candidates.length === 0) {
			throw new Error(`No potion found for nature=${nature} rarity=${rarity}`);
		}
		return RandomUtils.crowniclesRandom.pick(candidates);
	}

	/**
	 * Check if any potion with the given nature and rarity exists
	 */
	public override hasItemWithNatureAndRarity(nature: number, rarity: number): boolean {
		return this.getValuesArray().some(item => item.nature === nature && item.rarity === rarity);
	}

	/**
	 * Get a random shop potion. The remedies are never sold
	 * @param excludeId Prevent the potion to be with this id
	 */
	public randomShopPotion(excludeId = -1): Potion {
		return RandomUtils.crowniclesRandom.pick(
			this.getValuesArray()
				.filter(item => item.isSoldInShops() && item.id !== excludeId)
		);
	}

	/**
	 * The potion of the given cooked remedy
	 */
	public getRemedyPotion(remedy: CookedRemedy): Potion | undefined {
		return this.getValuesArray().find(potion => potion.remedy === remedy);
	}
}
