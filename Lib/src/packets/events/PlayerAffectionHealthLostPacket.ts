import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";

/**
 * The affection of the player made them lose a share of its spread health loss
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class PlayerAffectionHealthLostPacket extends CrowniclesPacket {
	keycloakId!: string;

	affectionId!: string;

	healthLost!: number;
}
