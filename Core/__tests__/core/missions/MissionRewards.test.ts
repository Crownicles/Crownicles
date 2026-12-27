import {
	beforeEach, describe, expect, it, vi
} from "vitest";

const { blessings } = vi.hoisted(() => ({
	blessings: {
		daily: 1, score: 1, money: 1
	}
}));
vi.mock("../../../src/core/blessings/BlessingManager", () => ({
	BlessingManager: { getInstance: () => ({
		getDailyMissionMultiplier: (): number => blessings.daily,
		getScoreMultiplier: (): number => blessings.score,
		applyMoneyBlessing: (amount: number): number => Math.round(amount * blessings.money)
	}) }
}));
vi.mock("../../../src/data/Campaign", () => ({
	CampaignData: { getMissions: () => [
		{},
		{
			tokensToWin: 4, petRewardTypeId: 7
		}
	] }
}));

import {
	campaignMissionReward, dailyMissionReward, expectedMissionReward, sideMissionReward
} from "../../../src/core/missions/MissionRewards";
import type { Player } from "../../../src/core/database/game/models/Player";
import { Constants } from "../../../../Lib/src/constants/Constants";

const STORED = {
	pointsToWin: 80, xpToWin: 100, gemsToWin: 2, moneyToWin: 200
};

function playerTaking(tokens: number): Player {
	return { getTokenGain: (amount: number): number => Math.min(amount, tokens) } as unknown as Player;
}

describe("what a mission pays", () => {
	beforeEach(() => Object.assign(blessings, {
		daily: 1, score: 1, money: 1
	}));

	it("pays no gem for a side mission, and no point in the campaign", () => {
		expect(sideMissionReward(STORED)).toEqual({
			...STORED, gemsToWin: 0
		});
		expect(campaignMissionReward(STORED, 2)).toEqual({
			...STORED, pointsToWin: 0, tokensToWin: 4, petRewardTypeId: 7
		});
		expect(campaignMissionReward(STORED, 0).tokensToWin).toBeUndefined();
	});

	it("applies the daily multipliers and the daily blessing", () => {
		blessings.daily = 3;
		expect(dailyMissionReward(STORED)).toEqual({
			pointsToWin: Math.round(80 * Constants.MISSIONS.DAILY_MISSION_POINTS_MULTIPLIER * 3),
			xpToWin: 300,
			gemsToWin: 6,
			moneyToWin: Math.round(200 * Constants.MISSIONS.DAILY_MISSION_MONEY_MULTIPLIER * 3)
		});
	});

	it("announces the blessed amounts and only the tokens the cap lets through", () => {
		blessings.score = 1.1;
		blessings.money = 1.5;
		expect(expectedMissionReward(campaignMissionReward(STORED, 2), playerTaking(1))).toEqual({
			pointsToWin: 0, xpToWin: 100, gemsToWin: 2, moneyToWin: 300, tokensToWin: 1, petRewardTypeId: 7
		});
		expect(expectedMissionReward(sideMissionReward(STORED), playerTaking(0))).toEqual({
			pointsToWin: 88, xpToWin: 100, gemsToWin: 0, moneyToWin: 300
		});
	});
});
