import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandSkyObservePacketRes } from "../../../../../Lib/src/packets/commands/CommandSkyObservePacket";
import { SkyObserveRes } from "../../../../../WsPackets/src/fromServer/sky/SkyObserveRes";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { skyEventView } from "../SkyDisplay";

export default class SkyServerTranslator {
	@fromServerTranslator(CommandSkyObservePacketRes, SkyObserveRes)
	public static observe(_context: PacketContext, packet: CommandSkyObservePacketRes): Promise<SkyObserveRes> {
		const {
			observation, nextRendezvous
		} = packet;
		return asyncMakeFromServerPacket(SkyObserveRes, {
			hasTelescope: packet.hasTelescope,
			moonPhase: packet.moonPhase,
			isNight: packet.isNight,
			...observation
				? {
					observation: {
						...observation, event: skyEventView(observation.event)
					}
				}
				: {},
			...nextRendezvous ? { nextRendezvous: skyEventView(nextRendezvous) } : {}
		});
	}
}
