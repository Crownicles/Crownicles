import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportReinforceSailAcceptPacketRes, CommandReportReinforceSailRefusePacketRes, CommandReportReinforceSailUnavailablePacketRes
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	REINFORCE_SAIL_OUTCOMES, ReinforceSailOutcome, ReportReinforceSailRes
} from "../../../../../WsPackets/src/fromServer/report/ReportReinforceSailRes";

function tell(outcome: ReinforceSailOutcome): Promise<ReportReinforceSailRes> {
	return asyncMakeFromServerPacket(ReportReinforceSailRes, { outcome });
}

/** Every end of the offer to reinforce the sail of the boat leaving the island. */
export default class ReportReinforceSailServerTranslator {
	@fromServerTranslator(CommandReportReinforceSailAcceptPacketRes, ReportReinforceSailRes)
	public static reinforced(_context: PacketContext, packet: CommandReportReinforceSailAcceptPacketRes): Promise<ReportReinforceSailRes> {
		return tell({
			type: REINFORCE_SAIL_OUTCOMES.REINFORCED, damage: packet.damage
		});
	}

	@fromServerTranslator(CommandReportReinforceSailRefusePacketRes, ReportReinforceSailRes)
	public static refused(_context: PacketContext, _packet: CommandReportReinforceSailRefusePacketRes): Promise<ReportReinforceSailRes> {
		return tell({ type: REINFORCE_SAIL_OUTCOMES.REFUSED });
	}

	@fromServerTranslator(CommandReportReinforceSailUnavailablePacketRes, ReportReinforceSailRes)
	public static unavailable(_context: PacketContext, _packet: CommandReportReinforceSailUnavailablePacketRes): Promise<ReportReinforceSailRes> {
		return tell({ type: REINFORCE_SAIL_OUTCOMES.UNAVAILABLE });
	}
}
