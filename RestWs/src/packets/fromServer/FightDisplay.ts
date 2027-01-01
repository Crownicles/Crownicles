import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import { KingGuardIdentity } from "../../../../Lib/src/utils/KingGuardIdentity";
import { FightParticipant } from "../../../../WsPackets/src/objects/Fight";
import { resolvePlayerName } from "./PlayerDisplay";

type FighterIdentity = {
	keycloakId?: string; monsterId?: string;
};

export async function fightParticipant(context: PacketContext, fighter: FighterIdentity): Promise<FightParticipant> {
	const kingGuardId = KingGuardIdentity.getGuardId(fighter.keycloakId);
	if (kingGuardId !== null) {
		return {
			isSelf: false, isKingGuard: true, kingGuardId
		};
	}
	const name = fighter.keycloakId ? await resolvePlayerName(fighter.keycloakId) : null;
	return {
		isSelf: Boolean(fighter.keycloakId && fighter.keycloakId === context.keycloakId),
		...name ? { name } : {},
		...fighter.monsterId ? { monsterId: fighter.monsterId } : {}
	};
}
