import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandMissionPlayerNotFoundPacket, CommandMissionsPacketRes
} from "../../../../../Lib/src/packets/commands/CommandMissionsPacket";
import { MissionsRes } from "../../../../../WsPackets/src/fromServer/missions/MissionsRes";
import { PlayerNotFound } from "../../../../../WsPackets/src/fromServer/common/PlayerNotFound";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import { missionData } from "../MissionDisplay";
import { questProgress } from "../QuestDisplay";
import { QuestUpdatedPacket } from "../../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { QuestUpdatedRes } from "../../../../../WsPackets/src/fromServer/missions/QuestUpdatedRes";

export default class MissionsCommandServerTranslator {
	@fromServerTranslator(CommandMissionsPacketRes, MissionsRes)
	public static translate(_context: PacketContext, packet: CommandMissionsPacketRes): Promise<MissionsRes> {
		return asyncMakeFromServerPacket(MissionsRes, {
			missions: packet.missions.map(missionData),
			campaignProgression: packet.campaignProgression,
			maxCampaignNumber: packet.maxCampaignNumber,
			maxSideMissionSlots: packet.maxSideMissionSlots,
			dailyMission: packet.dailyMission,
			kingChallenge: {
				weeklyScore: packet.kingChallenge.weeklyScore,
				tier: packet.kingChallenge.tier,
				thresholds: packet.kingChallenge.thresholds,
				nextResetDate: packet.kingChallenge.nextResetDate
			},
			quests: packet.quests.map(questProgress)
		});
	}

	@fromServerTranslator(QuestUpdatedPacket, QuestUpdatedRes)
	public static questUpdated(context: PacketContext, packet: QuestUpdatedPacket): Promise<QuestUpdatedRes> {
		return asyncMakeFromServerPacket(QuestUpdatedRes, {
			self: packet.keycloakId === context.keycloakId,
			quest: questProgress(packet.quest),
			update: packet.update,
			...packet.completedCategories?.length ? { completedCategories: packet.completedCategories } : {}
		});
	}

	@fromServerTranslator(CommandMissionPlayerNotFoundPacket, PlayerNotFound)
	public static notFound(_context: PacketContext, _packet: CommandMissionPlayerNotFoundPacket): Promise<PlayerNotFound> {
		return asyncMakeFromServerPacket(PlayerNotFound, {});
	}
}
