import { fromClientTranslator } from "../FromClientTranslator";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandHelpPacketReq } from "../../../../../Lib/src/packets/commands/CommandHelpPacket";
import { HelpReq } from "../../../../../WsPackets/src/fromClient/HelpReq";

export default class HelpClientTranslator {
	@fromClientTranslator(HelpReq)
	public static translate(_context: PacketContext, _packet: HelpReq): Promise<CommandHelpPacketReq> {
		return asyncMakePacket(CommandHelpPacketReq, {});
	}
}
