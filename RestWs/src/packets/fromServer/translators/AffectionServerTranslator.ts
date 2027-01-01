import { Effect } from "../../../../../Lib/src/types/Effect";
import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerAffectionFallenPacket } from "../../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { PlayerAffectionHealthLostPacket } from "../../../../../Lib/src/packets/events/PlayerAffectionHealthLostPacket";
import { PlayerAlterationEndedPacket } from "../../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerHealthAffectedPacket } from "../../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { PlayerDebtRepayablePacket } from "../../../../../Lib/src/packets/events/PlayerDebtRepayablePacket";
import { PlayerDeathPacket } from "../../../../../Lib/src/packets/events/PlayerDeathPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	AFFECTION_NEWS, AffectionNews, AffectionNewsRes, DebtRepayableRes, PlayerDeathRes
} from "../../../../../WsPackets/src/fromServer/character/AffectionRes";
import { affectionNotice } from "../AffectionDisplay";

/** A daily bonus of the guild heals every member: only the news of the player the packet goes to is theirs. */
function tell(context: PacketContext, keycloakId: string, news: AffectionNews): Promise<AffectionNewsRes> {
	return asyncMakeFromServerPacket(AffectionNewsRes, {
		self: keycloakId === context.keycloakId, news
	});
}

function healingRestored(packet: PlayerAlterationEndedPacket): boolean {
	return !packet.remainingAffectionId && Effect.getById(packet.alterationId)?.effects.healingMultiplier !== undefined;
}

export default class AffectionServerTranslator {
	@fromServerTranslator(PlayerAffectionFallenPacket, AffectionNewsRes)
	public static fallen(context: PacketContext, packet: PlayerAffectionFallenPacket): Promise<AffectionNewsRes> {
		return tell(context, packet.keycloakId, {
			type: AFFECTION_NEWS.FALLEN, notice: affectionNotice(packet)
		});
	}

	@fromServerTranslator(PlayerAlterationEndedPacket, AffectionNewsRes)
	public static ended(context: PacketContext, packet: PlayerAlterationEndedPacket): Promise<AffectionNewsRes> {
		return tell(context, packet.keycloakId, {
			type: AFFECTION_NEWS.ENDED,
			alterationId: packet.alterationId,
			cause: packet.cause,
			...packet.remainingAffectionId ? { remainingAffectionId: packet.remainingAffectionId } : {},
			...packet.caughtAffectionId ? { caughtAffectionId: packet.caughtAffectionId } : {},
			...healingRestored(packet) ? { healingRestored: true } : {},
			...packet.healthRecovered ? { healthRecovered: packet.healthRecovered } : {},
			...packet.healthAffectionShare ? { healthAffectionShare: packet.healthAffectionShare } : {}
		});
	}

	@fromServerTranslator(PlayerAffectionHealthLostPacket, AffectionNewsRes)
	public static healthLost(context: PacketContext, packet: PlayerAffectionHealthLostPacket): Promise<AffectionNewsRes> {
		return tell(context, packet.keycloakId, {
			type: AFFECTION_NEWS.HEALTH_LOST, affectionId: packet.affectionId, healthLost: packet.healthLost
		});
	}

	@fromServerTranslator(PlayerHealthAffectedPacket, AffectionNewsRes)
	public static healthAffected(context: PacketContext, packet: PlayerHealthAffectedPacket): Promise<AffectionNewsRes> {
		return tell(context, packet.keycloakId, {
			type: AFFECTION_NEWS.HEALTH_AFFECTED, share: packet.share
		});
	}

	@fromServerTranslator(PlayerDebtRepayablePacket, DebtRepayableRes)
	public static debtRepayable(context: PacketContext, packet: PlayerDebtRepayablePacket): Promise<DebtRepayableRes> {
		return asyncMakeFromServerPacket(DebtRepayableRes, { self: packet.keycloakId === context.keycloakId });
	}

	@fromServerTranslator(PlayerDeathPacket, PlayerDeathRes)
	public static death(_context: PacketContext, packet: PlayerDeathPacket): Promise<PlayerDeathRes> {
		return asyncMakeFromServerPacket(PlayerDeathRes, { fullRecoveryAt: packet.fullRecoveryAt });
	}
}
