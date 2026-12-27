import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	Player, Players
} from "../../core/database/game/models/Player";
import {
	CommandMissionPlayerNotFoundPacket,
	CommandMissionsPacketReq,
	CommandMissionsPacketRes
} from "../../../../Lib/src/packets/commands/CommandMissionsPacket";
import {
	commandRequires, CommandUtils
} from "../../core/utils/CommandUtils";
import { MissionSlots } from "../../core/database/game/models/MissionSlot";
import {
	PlayerMissionsInfos
} from "../../core/database/game/models/PlayerMissionsInfo";
import {
	BaseMission, MissionType
} from "../../../../Lib/src/types/CompletedMission";
import {
	campaignMissionReward, dailyMissionReward, expectedMissionReward, sideMissionReward
} from "../../core/missions/MissionRewards";
import { DailyMissions } from "../../core/database/game/models/DailyMission";
import { Campaign } from "../../core/missions/Campaign";
import { MissionsController } from "../../core/missions/MissionsController";
import {
	datesAreOnSameDay, dateToMs, getTomorrowMidnight
} from "../../../../Lib/src/utils/TimeUtils";
import { getKingChallengeProgress } from "../../core/kingChallenge/KingChallenge";
import { getObtainedQuestsProgress } from "../../core/quests/Quests";
import { BLOCKABLE_ACTIONS } from "../../../../Lib/src/constants/AlterationBlockingConstants";

export default class MissionsCommand {
	@commandRequires(CommandMissionsPacketReq, {
		action: BLOCKABLE_ACTIONS.CONSULT,
		notBlocked: false,
		disallowedEffects: CommandUtils.DISALLOWED_EFFECTS.NOT_STARTED_OR_DEAD,
		whereAllowed: CommandUtils.WHERE.EVERYWHERE
	})
	async execute(response: CrowniclesPacket[], player: Player, packet: CommandMissionsPacketReq, context: PacketContext): Promise<void> {
		const toCheckPlayer = packet.askedPlayer.keycloakId
			? packet.askedPlayer.keycloakId === context.keycloakId
				? player
				: await Players.getByKeycloakId(packet.askedPlayer.keycloakId)
			: await Players.getByRank(packet.askedPlayer.rank!);

		if (!toCheckPlayer?.hasStartedToPlay()) {
			response.push(makePacket(CommandMissionPlayerNotFoundPacket, {}));
			return;
		}

		if (toCheckPlayer.id === player.id && !packet.passive) {
			await MissionsController.update(player, response, { missionId: "commandMission" });
		}

		const missionInfo = await PlayerMissionsInfos.getOfPlayer(toCheckPlayer.id);
		const missionSlots = await MissionSlots.getOfPlayer(toCheckPlayer.id);
		const baseMissions: BaseMission[] = missionSlots.map(slot => ({
			...MissionsController.prepareMissionSlot(slot),
			expectedReward: expectedMissionReward(slot.isCampaign()
				? campaignMissionReward(slot, missionInfo.campaignProgression)
				: sideMissionReward(slot), toCheckPlayer)
		}));

		const dailyMission = (await DailyMissions.getOrGenerate())!.toJSON();
		baseMissions.push(MissionsController.prepareBaseMission({
			...dailyMission,
			expectedReward: expectedMissionReward(dailyMissionReward(dailyMission), toCheckPlayer),

			/*
			 * We are using the expiresAt field to store the last time the daily mission was completed,
			 * And the front-end will use the data to calculate the time left to complete it
			 */
			expiresAt: new Date(missionInfo.lastDailyMissionCompleted).toString(),
			missionType: MissionType.DAILY,
			numberDone: missionInfo.dailyMissionNumberDone
		}));

		response.push(makePacket(CommandMissionsPacketRes, {
			keycloakId: toCheckPlayer.keycloakId,
			missions: baseMissions,
			maxCampaignNumber: Campaign.getMaxCampaignNumber(),
			campaignProgression: missionInfo.campaignProgression,
			maxSideMissionSlots: toCheckPlayer.getMissionSlotsNumber(),
			dailyMission: {
				completed: datesAreOnSameDay(new Date(), new Date(missionInfo.lastDailyMissionCompleted)),
				resetsAt: dateToMs(getTomorrowMidnight())
			},
			kingChallenge: await getKingChallengeProgress(toCheckPlayer),
			quests: await getObtainedQuestsProgress(toCheckPlayer)
		}));
	}
}
