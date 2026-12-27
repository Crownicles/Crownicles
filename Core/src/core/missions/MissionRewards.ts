import { MissionRewardToWin } from "../../../../Lib/src/types/CompletedMission";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { CampaignData } from "../../data/Campaign";
import { BlessingManager } from "../blessings/BlessingManager";
import type { Player } from "../database/game/models/Player";

/**
 * What is stored with a mission when it is given
 */
type StoredReward = Pick<MissionRewardToWin, "pointsToWin" | "xpToWin" | "gemsToWin" | "moneyToWin">;

export function sideMissionReward({
	pointsToWin, xpToWin, moneyToWin
}: StoredReward): MissionRewardToWin {
	return {
		pointsToWin,
		xpToWin,
		moneyToWin,
		gemsToWin: 0 // Don't win gems in secondary missions
	};
}

export function dailyMissionReward({
	pointsToWin, xpToWin, gemsToWin, moneyToWin
}: StoredReward): MissionRewardToWin {
	const blessingMultiplier = BlessingManager.getInstance().getDailyMissionMultiplier();
	return {
		gemsToWin: Math.round(gemsToWin * blessingMultiplier),
		xpToWin: Math.round(xpToWin * blessingMultiplier),
		moneyToWin: Math.round(moneyToWin * Constants.MISSIONS.DAILY_MISSION_MONEY_MULTIPLIER * blessingMultiplier),
		pointsToWin: Math.round(pointsToWin * Constants.MISSIONS.DAILY_MISSION_POINTS_MULTIPLIER * blessingMultiplier)
	};
}

/**
 * @param mission The slot of the campaign
 * @param campaignProgression The position of the mission in the campaign, starting at 1
 */
export function campaignMissionReward({
	xpToWin, gemsToWin, moneyToWin
}: StoredReward, campaignProgression: number): MissionRewardToWin {
	const campaignMission = CampaignData.getMissions()[campaignProgression - 1];
	return {
		pointsToWin: 0, // Campaign doesn't give points
		xpToWin,
		gemsToWin,
		moneyToWin,
		tokensToWin: campaignMission?.tokensToWin,
		petRewardTypeId: campaignMission?.petRewardTypeId
	};
}

/**
 * What the player would be credited with, were the mission completed now: the blessings and the token cap apply at the credit
 */
export function expectedMissionReward(reward: MissionRewardToWin, player: Player): MissionRewardToWin {
	const blessings = BlessingManager.getInstance();
	return {
		...reward,
		moneyToWin: blessings.applyMoneyBlessing(reward.moneyToWin),
		pointsToWin: Math.round(reward.pointsToWin * blessings.getScoreMultiplier()),
		...reward.tokensToWin ? { tokensToWin: player.getTokenGain(reward.tokensToWin, NumberChangeReason.MISSION_FINISHED) } : {}
	};
}
