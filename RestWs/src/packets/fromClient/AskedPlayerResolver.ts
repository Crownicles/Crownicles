import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import { InvalidClientPacketError } from "./InvalidClientPacketError";
import { AskedPlayer } from "../../../../WsPackets/src/objects/AskedPlayer";

function isAskedPlayer(value: unknown): value is AskedPlayer {
	if (typeof value !== "object" || value === null) {
		return false;
	}
	const {
		keycloakId, rank
	} = value as Record<string, unknown>;
	return (keycloakId === undefined || typeof keycloakId === "string") && (rank === undefined || Number.isSafeInteger(rank));
}

/**
 * Resolves the player targeted by a client request.
 * An empty asked player means the client asks about itself, so it falls back on the authenticated user.
 * @param context
 * @param askedPlayer
 */
export function resolveAskedPlayer(context: PacketContext, askedPlayer: AskedPlayer): AskedPlayer {
	if (!isAskedPlayer(askedPlayer)) {
		throw new InvalidClientPacketError("Invalid asked player");
	}
	if (askedPlayer.keycloakId) {
		return { keycloakId: askedPlayer.keycloakId };
	}

	if (askedPlayer.rank) {
		return { rank: askedPlayer.rank };
	}

	return { keycloakId: context.keycloakId };
}
