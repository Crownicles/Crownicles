export enum MissionType {
	NORMAL = "sideMission",
	DAILY = "daily",
	CAMPAIGN = "campaign"
}

export type MissionRewardToWin = {
	pointsToWin: number;
	xpToWin: number;
	gemsToWin: number;
	moneyToWin: number;
	tokensToWin?: number;
	petRewardTypeId?: number;
};

export interface CompletedMission extends BaseMission, MissionRewardToWin {}

export type BaseMission = {
	missionId: string;
	missionObjective: number;
	missionVariant: number;
	numberDone: number;
	saveBlob?: string;
	missionType: MissionType;
	expiresAt?: string;
	fightAction?: string;
	mapType?: string;

	/**
	 * What completing the mission would credit now, only told with the missions left to do
	 */
	expectedReward?: MissionRewardToWin;
};
