import { fromClientTranslator } from "../FromClientTranslator";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandSkyObservePacketReq } from "../../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { SkyObserveReq } from "../../../../../WsPackets/src/fromClient/SkyObserveReq";

export default class SkyClientTranslator {
	@fromClientTranslator(SkyObserveReq)
	public static observe(_context: PacketContext, _packet: SkyObserveReq): Promise<CommandSkyObservePacketReq> {
		return asyncMakePacket(CommandSkyObservePacketReq, {});
	}
}
