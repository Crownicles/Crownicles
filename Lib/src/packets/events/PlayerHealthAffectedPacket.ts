import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { HealthAffectionShare } from "../../types/AlterationTypes";

/**
 * The affection of the player changed a health loss or a heal, told next to the message showing it
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class PlayerHealthAffectedPacket extends CrowniclesPacket {
	keycloakId!: string;

	share!: HealthAffectionShare;
}
