import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { MainItemDetails } from "../../types/MainItemDetails";
import { SupportItemDetails } from "../../types/SupportItemDetails";
import { MaterialQuantity } from "../../types/MaterialQuantity";
import { PlantId } from "../../constants/PlantConstants";
import { SpecialItemId } from "../../types/SpecialItem";

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandInventoryPacketReq extends CrowniclesPacket {
	askedPlayer!: {
		rank?: number;
		keycloakId?: string;
	};
}

/** An item kept in reserve, with what selling it pays right now. */
export type SellableItem<Details> = {
	display: Details; slot: number; sellPrice: number;
};

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandInventoryPacketRes extends CrowniclesPacket {
	foundPlayer!: boolean;

	keycloakId?: string;

	data?: {
		weapon: MainItemDetails;
		armor: MainItemDetails;
		potion: SupportItemDetails;
		remedyPocket?: SupportItemDetails;
		pendingDoses: number;
		object: SupportItemDetails;
		backupWeapons: SellableItem<MainItemDetails>[];
		backupArmors: SellableItem<MainItemDetails>[];
		backupPotions: {
			display: SupportItemDetails; slot: number;
		}[];
		backupObjects: SellableItem<SupportItemDetails>[];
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

			/**
			 * Whether the plant inventory is magically linked to the home plant storage
			 */
			linkedToHomeStorage: boolean;
		};
	};

	/**
	 * Whether the player has the expedition talisman
	 */
	hasTalisman?: boolean;

	/**
	 * Whether the player has the clone talisman (pet counts in defense fights and small events while on expedition)
	 */
	hasCloneTalisman?: boolean;

	/**
	 * Whether the player has the Heart of the Sylvan talisman (remote garden harvest)
	 */
	hasRemoteHarvestTalisman?: boolean;

	/**
	 * Special items kept with the talismans
	 */
	specialItems?: SpecialItemId[];

	/**
	 * Whether the player has the veil talisman (the affection is ignored in the defense fights)
	 */
	hasVeilTalisman?: boolean;

	/**
	 * When the daily bonus may be claimed again, so a front end can say beforehand why it cannot be
	 * claimed right now instead of letting the player find out by asking for it
	 */
	dailyBonusAvailableAt?: number;
}
