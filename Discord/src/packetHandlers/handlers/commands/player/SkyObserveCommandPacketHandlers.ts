import { packetHandler } from "../../../PacketHandler";
import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandSkyObservePacketRes } from "../../../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { handleSkyObservation } from "../../../../utils/SkyObservationDisplay";

export default class SkyObserveCommandPacketHandlers {
	@packetHandler(CommandSkyObservePacketRes)
	async skyObserveRes(context: PacketContext, packet: CommandSkyObservePacketRes): Promise<void> {
		await handleSkyObservation(context, packet);
	}
}
