import { fromClientTranslator } from "../FromClientTranslator";
import { InvalidClientPacketError } from "../InvalidClientPacketError";
import {
	asyncMakePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBossLeaderboardReq, CommandReportBossPersonalRecordsReq
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { FightConstants } from "../../../../../Lib/src/constants/FightConstants";
import {
	BossLeaderboardReq, BossRecordsReq
} from "../../../../../WsPackets/src/fromClient/BossArchivesReq";

export default class BossArchivesClientTranslator {
	@fromClientTranslator(BossRecordsReq)
	public static records(_context: PacketContext, _packet: BossRecordsReq): Promise<CommandReportBossPersonalRecordsReq> {
		return asyncMakePacket(CommandReportBossPersonalRecordsReq, {});
	}

	@fromClientTranslator(BossLeaderboardReq)
	public static leaderboard(_context: PacketContext, packet: BossLeaderboardReq): Promise<CommandReportBossLeaderboardReq> {
		const monsterId = Object.values(FightConstants.FINAL_BOSS_MONSTER_IDS).find(id => id === packet.monsterId);
		if (!monsterId || !Number.isSafeInteger(packet.classId)) {
			throw new InvalidClientPacketError("Invalid boss leaderboard");
		}
		return asyncMakePacket(CommandReportBossLeaderboardReq, {
			monsterId, classId: packet.classId
		});
	}
}
