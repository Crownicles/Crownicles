import { fromClientTranslator } from "../FromClientTranslator";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportPacketReq, CommandReportReinforceSailPacketReq, CommandReportSetOffPacketReq, CommandReportUseTokensPacketReq, CommandReportWakeUpPacketReq
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReportReq } from "../../../../../WsPackets/src/fromClient/ReportReq";
import {
	SetOffReq, WakeUpReq
} from "../../../../../WsPackets/src/fromClient/ActivityExitReq";
import { ReportReinforceSailReq } from "../../../../../WsPackets/src/fromClient/ReportReinforceSailReq";
import { ReportUseTokensReq } from "../../../../../WsPackets/src/fromClient/ReportUseTokensReq";

export default class ReportCommandClientTranslator {
	@fromClientTranslator(ReportReq)
	public static translate(_context: PacketContext, _packet: ReportReq): Promise<CommandReportPacketReq> {
		return asyncMakePacket(CommandReportPacketReq, {});
	}

	@fromClientTranslator(ReportUseTokensReq)
	public static translateUseTokens(_context: PacketContext, _packet: ReportUseTokensReq): Promise<CommandReportUseTokensPacketReq> {
		return asyncMakePacket(CommandReportUseTokensPacketReq, {});
	}

	@fromClientTranslator(ReportReinforceSailReq)
	public static translateReinforceSail(_context: PacketContext, _packet: ReportReinforceSailReq): Promise<CommandReportReinforceSailPacketReq> {
		return asyncMakePacket(CommandReportReinforceSailPacketReq, {});
	}

	@fromClientTranslator(WakeUpReq)
	public static translateWakeUp(_context: PacketContext, _packet: WakeUpReq): Promise<CommandReportWakeUpPacketReq> {
		return asyncMakePacket(CommandReportWakeUpPacketReq, {});
	}

	@fromClientTranslator(SetOffReq)
	public static translateSetOff(_context: PacketContext, _packet: SetOffReq): Promise<CommandReportSetOffPacketReq> {
		return asyncMakePacket(CommandReportSetOffPacketReq, {});
	}
}
