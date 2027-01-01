import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { MissionsCompletedPacket } from "../../../../../Lib/src/packets/events/MissionsCompletedPacket";
import { CompletedMission as LibCompletedMission } from "../../../../../Lib/src/types/CompletedMission";
import { MissionsCompletedRes } from "../../../../../WsPackets/src/fromServer/missions/MissionsCompletedRes";
import { CompletedMission } from "../../../../../WsPackets/src/objects/Mission";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	missionData, missionReward
} from "../MissionDisplay";

function completedMission(completed: LibCompletedMission): CompletedMission {
	const {
		pointsToWin, xpToWin, gemsToWin, moneyToWin, tokensToWin, petRewardTypeId, ...mission
	} = completed;
	return {
		mission: missionData(mission), reward: missionReward(completed)
	};
}

export default class MissionsCompletedServerTranslator {
	@fromServerTranslator(MissionsCompletedPacket, MissionsCompletedRes)
	public static translate(_context: PacketContext, packet: MissionsCompletedPacket): Promise<MissionsCompletedRes> {
		return asyncMakeFromServerPacket(MissionsCompletedRes, {
			missions: packet.missions.map(completedMission),
			...packet.moneyBlessingBonus ? { moneyBlessingBonus: packet.moneyBlessingBonus } : {},
			...packet.nextCampaignMission ? { nextCampaignMission: missionData(packet.nextCampaignMission) } : {},
			...packet.discoveredRecipes ? { discoveredRecipes: packet.discoveredRecipes } : {}
		});
	}
}
