import { fromClientTranslator } from "../FromClientTranslator";
import { InvalidClientPacketError } from "../InvalidClientPacketError";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandPlayerSearchPacketReq } from "../../../../../Lib/src/packets/commands/CommandPlayerSearchPacket";
import {
	PLAYER_SEARCH_PURPOSES, PlayerSearchConstants, PlayerSearchPurpose
} from "../../../../../Lib/src/constants/PlayerSearchConstants";
import { CrowniclesLogger } from "../../../../../Lib/src/logs/CrowniclesLogger";
import { PlayerSearchReq } from "../../../../../WsPackets/src/fromClient/PlayerSearchReq";
import { PlayerSearchRes } from "../../../../../WsPackets/src/fromServer/common/PlayerSearchRes";
import { PlayerSearchOutcome } from "../../../../../WsPackets/src/objects/PlayerSearch";
import { makeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { PlayerNameDirectory } from "../../../services/PlayerNameDirectory";
import { acceptsPlayerSearch } from "../../../services/PlayerSearchQuota";
import { WebSocketServer } from "../../../services/WebSocketServer";

function isPurpose(purpose: unknown): purpose is PlayerSearchPurpose {
	return Object.values(PLAYER_SEARCH_PURPOSES).some(known => known === purpose);
}

function validatedSearch(search: unknown): string {
	const text = typeof search === "string" ? search.trim() : "";
	if (text.length < PlayerSearchConstants.MIN_LENGTH || text.length > PlayerSearchConstants.MAX_LENGTH) {
		throw new InvalidClientPacketError("Invalid player search");
	}
	return text;
}

/** Tells the app why nobody was looked for, rather than let it wait for an answer that will not come. */
function refuse(context: PacketContext, outcome: PlayerSearchOutcome): null {
	WebSocketServer.dispatchPacketsToClient(context.keycloakId!, [
		{
			...context.packetId === undefined ? {} : { id: context.packetId },
			name: PlayerSearchRes.wireName,
			packet: makeFromServerPacket(PlayerSearchRes, { outcome })
		}
	]);
	return null;
}

export default class PlayerSearchClientTranslator {
	@fromClientTranslator(PlayerSearchReq)
	public static async search(context: PacketContext, packet: PlayerSearchReq): Promise<CommandPlayerSearchPacketReq | null> {
		const text = validatedSearch(packet.search);
		const { purpose } = packet;
		if (!isPurpose(purpose)) {
			throw new InvalidClientPacketError("Invalid player search purpose");
		}
		if (!acceptsPlayerSearch(context.keycloakId!)) {
			return refuse(context, { type: "tooMany" });
		}
		try {
			const keycloakIds = await PlayerNameDirectory.search(text);
			return await asyncMakePacket(CommandPlayerSearchPacketReq, {
				keycloakIds, purpose
			});
		}
		catch (error) {
			CrowniclesLogger.errorWithObj("Could not search the players by name", error);
			return refuse(context, { type: "unavailable" });
		}
	}
}
