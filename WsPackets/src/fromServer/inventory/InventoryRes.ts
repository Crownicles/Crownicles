import { FromServerPacket } from "../FromServerPacket";
import { MaterialQuantity } from "../../objects/MaterialQuantity";
import { SupportItem } from "../../objects/SupportItem";
import { MainItem } from "../../objects/MainItem";
import { PlantId } from "../../objects/PlantId";
import { SpecialItemId } from "../../objects/SpecialItem";

/** An item kept in reserve, with what selling it pays right now. */
export type SellableItem<Item> = {
	display: Item; slot: number; sellPrice: number;
};

export class InventoryRes extends FromServerPacket {
	public static readonly wireName = "InventoryRes";

	foundPlayer!: boolean;

	data?: {
		weapon: MainItem;
		armor: MainItem;
		potion: SupportItem;

		/** The separate pocket only a remedy fits in. */
		remedyPocket?: SupportItem;

		/** First doses of remedies waiting for a free slot. */
		pendingDoses: number;
		object: SupportItem;
		backupWeapons: SellableItem<MainItem>[];
		backupArmors: SellableItem<MainItem>[];
		backupPotions: {
			display: SupportItem;
			slot: number;
		}[];
		backupObjects: SellableItem<SupportItem>[];
		slots: {
			weapons: number;
			armors: number;
			potions: number;
			objects: number;
		};
		materials: MaterialQuantity[];
		plants?: {
			seed?: PlantId;
			plantSlots: {
				plantId: PlantId;
				slot: number;
			}[];
			maxPlantSlots: number;

			/** The last tanner plant slot links the plants to the chest of a home with a garden: they are delivered there first. */
			linkedToHomeStorage: boolean;
		};
	};

	hasTalisman?: boolean;

	hasCloneTalisman?: boolean;

	hasRemoteHarvestTalisman?: boolean;

	hasVeilTalisman?: boolean;

	/** What the player keeps forever along with the talismans. */
	specialItems?: SpecialItemId[];

	/** When the daily bonus may be claimed again, absent while it is ready. */
	dailyBonusAvailableAt?: number;
}
