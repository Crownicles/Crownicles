import { fromClientTranslator } from "../FromClientTranslator";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandRespawnPacketReq } from "../../../../../Lib/src/packets/commands/CommandRespawnPacket";
import { CommandUnlockPacketReq } from "../../../../../Lib/src/packets/commands/CommandUnlockPacket";
import { CommandJoinBoatPacketReq } from "../../../../../Lib/src/packets/commands/CommandJoinBoatPacket";
import { CommandUpdatePacketReq } from "../../../../../Lib/src/packets/commands/CommandUpdatePacket";
import {
	RespawnReq, UnlockReq, UnlockPlayerReq, JoinBoatReq, VersionReq
} from "../../../../../WsPackets/src/fromClient/PlayerUtilityReq";
import { InvalidClientPacketError } from "../InvalidClientPacketError";
import { referencedKeycloakId } from "../../../services/PlayerReference";

export default class PlayerUtilityClientTranslator {
	/** The app only ever asks to see the terms: without `previewOnly`, Core brings a fully rested player back, and bills them, at once. */
	@fromClientTranslator(RespawnReq)
	public static respawn(_context: PacketContext, _packet: RespawnReq): Promise<CommandRespawnPacketReq> {
		return asyncMakePacket(CommandRespawnPacketReq, { previewOnly: true });
	}

	@fromClientTranslator(UnlockReq)
	public static unlock(_context: PacketContext, packet: UnlockReq): Promise<CommandUnlockPacketReq> {
		if (!Number.isSafeInteger(packet.rank) || packet.rank < 1) {
			throw new InvalidClientPacketError("Invalid prisoner rank");
		}
		return asyncMakePacket(CommandUnlockPacketReq, { askedPlayer: { rank: packet.rank } });
	}

	@fromClientTranslator(UnlockPlayerReq)
	public static unlockPlayer(_context: PacketContext, packet: UnlockPlayerReq): Promise<CommandUnlockPacketReq> {
		return asyncMakePacket(CommandUnlockPacketReq, { askedPlayer: { keycloakId: referencedKeycloakId(packet.playerRef) } });
	}

	@fromClientTranslator(JoinBoatReq)
	public static boat(_context: PacketContext, _packet: JoinBoatReq): Promise<CommandJoinBoatPacketReq> {
		return asyncMakePacket(CommandJoinBoatPacketReq, {});
	}

	@fromClientTranslator(VersionReq)
	public static version(_context: PacketContext, _packet: VersionReq): Promise<CommandUpdatePacketReq> {
		return asyncMakePacket(CommandUpdatePacketReq, {});
	}
}
