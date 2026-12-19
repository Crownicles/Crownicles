import {
	CrowniclesPacket, PacketDirection, sendablePacket
} from "../CrowniclesPacket";

/**
 * Packet sent by the bot once it displayed the help, so that the campaign counts the help command
 */
@sendablePacket(PacketDirection.FRONT_TO_BACK)
export class CommandHelpPacketReq extends CrowniclesPacket {}
