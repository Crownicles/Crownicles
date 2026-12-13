import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { ContestPlacement } from "../../types/ContestPlacement";

/** A letter of the king, delivered by a report during the newcomer's first week. Its gifts are already credited. */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class RoyalLetterPacket extends CrowniclesPacket {
	keycloakId!: string;

	/** From 1 to the number of letters of the first week. */
	letter!: number;

	letters!: number;

	tokens!: number;

	money!: number;

	gems!: number;

	/** The player's place in the ranking of the Contest, when they are ranked. */
	ranking?: ContestPlacement;
}
