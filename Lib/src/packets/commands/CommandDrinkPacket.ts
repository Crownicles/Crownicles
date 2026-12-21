import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { ItemNature } from "../../constants/ItemConstants";
import type { TimedAffectionData } from "./CommandReportPacket";
import type { Minute } from "../../types/TimeTypes";

@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandDrinkPacketReq extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandDrinkCancelDrink extends CrowniclesPacket {}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandDrinkPacketRes extends CrowniclesPacket {
	value!: number;

	itemNature!: ItemNature;

	remedyDoses?: number;

	relief?: TimedAffectionData & { minutesSaved: Minute };
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandDrinkNoAvailablePotion extends CrowniclesPacket {}

/**
 * The chosen remedy cures no affection of the player: it is not drunk and stays in the inventory
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandDrinkUselessRemedy extends CrowniclesPacket {}
