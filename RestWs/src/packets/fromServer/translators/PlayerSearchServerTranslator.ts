import { fromServerTranslator } from "../FromServerTranslator";
import { resolvePlayerName } from "../PlayerDisplay";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandPlayerSearchPacketRes } from "../../../../../Lib/src/packets/commands/CommandPlayerSearchPacket";
import { FoundPlayer as LibFoundPlayer } from "../../../../../Lib/src/types/FoundPlayer";
import { PlayerSearchRes } from "../../../../../WsPackets/src/fromServer/common/PlayerSearchRes";
import { FoundPlayer } from "../../../../../WsPackets/src/objects/PlayerSearch";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { playerReference } from "../../../services/PlayerReference";

/** A player whose name cannot be read could not be told from another one: they are left out. */
async function namedPlayer({
	keycloakId, ...player
}: LibFoundPlayer): Promise<FoundPlayer[]> {
	const name = await resolvePlayerName(keycloakId);
	return name
		? [
			{
				...player, name, playerRef: playerReference(keycloakId)
			}
		]
		: [];
}

export default class PlayerSearchServerTranslator {
	@fromServerTranslator(CommandPlayerSearchPacketRes, PlayerSearchRes)
	public static async found(_context: PacketContext, packet: CommandPlayerSearchPacketRes): Promise<PlayerSearchRes> {
		return asyncMakeFromServerPacket(PlayerSearchRes, { outcome: {
			type: "found", players: (await Promise.all(packet.players.map(namedPlayer))).flat()
		} });
	}
}
