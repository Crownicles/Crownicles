import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportSetOffRefusedRes, CommandReportSetOffRes, CommandReportWakeUpRefusedRes, CommandReportWakeUpRes
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	ACTIVITY_EXIT_OUTCOMES, ActivityExitRes
} from "../../../../../WsPackets/src/fromServer/report/ActivityExitRes";
import { optionalAffectionNotice } from "../AffectionDisplay";

export default class ActivityExitServerTranslator {
	@fromServerTranslator(CommandReportWakeUpRes, ActivityExitRes)
	public static wokeUp(_context: PacketContext, packet: CommandReportWakeUpRes): Promise<ActivityExitRes> {
		return asyncMakeFromServerPacket(ActivityExitRes, {
			outcome: {
				type: ACTIVITY_EXIT_OUTCOMES.WOKE_UP,
				...packet.recovery?.healthRecovered === undefined ? {} : { healthRecovered: packet.recovery.healthRecovered },
				...packet.recovery?.healthAffectionShare ? { healthAffectionShare: packet.recovery.healthAffectionShare } : {},
				affection: packet.affection,
				...optionalAffectionNotice(packet.affectionNotice)
			}
		});
	}

	@fromServerTranslator(CommandReportWakeUpRefusedRes, ActivityExitRes)
	public static wakeUpRefused(_context: PacketContext, _packet: CommandReportWakeUpRefusedRes): Promise<ActivityExitRes> {
		return asyncMakeFromServerPacket(ActivityExitRes, { outcome: { type: ACTIVITY_EXIT_OUTCOMES.WAKE_UP_REFUSED } });
	}

	@fromServerTranslator(CommandReportSetOffRes, ActivityExitRes)
	public static setOff(_context: PacketContext, packet: CommandReportSetOffRes): Promise<ActivityExitRes> {
		return asyncMakeFromServerPacket(ActivityExitRes, {
			outcome: {
				type: ACTIVITY_EXIT_OUTCOMES.SET_OFF,
				healthLost: packet.healthLost,
				...packet.extraDamage ? { extraDamage: packet.extraDamage } : {},
				affection: packet.affection,
				...optionalAffectionNotice(packet.affectionNotice)
			}
		});
	}

	@fromServerTranslator(CommandReportSetOffRefusedRes, ActivityExitRes)
	public static setOffRefused(_context: PacketContext, packet: CommandReportSetOffRefusedRes): Promise<ActivityExitRes> {
		return asyncMakeFromServerPacket(ActivityExitRes, {
			outcome: {
				type: ACTIVITY_EXIT_OUTCOMES.SET_OFF_REFUSED,
				reason: packet.reason,
				...packet.cost ? { cost: packet.cost } : {}
			}
		});
	}
}
