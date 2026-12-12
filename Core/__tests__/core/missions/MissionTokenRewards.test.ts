import {
	describe, expect, it, vi
} from "vitest";
import { MissionsController } from "../../../src/core/missions/MissionsController";
import type Player from "../../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo } from "../../../src/core/database/game/models/PlayerMissionsInfo";
import {
	CompletedMission, MissionType
} from "../../../../Lib/src/types/CompletedMission";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";

function completed(tokensToWin?: number): CompletedMission {
	return {
		missionId: "commandMission",
		missionObjective: 1,
		missionVariant: 0,
		numberDone: 1,
		missionType: MissionType.CAMPAIGN,
		pointsToWin: 0,
		xpToWin: 0,
		gemsToWin: 0,
		moneyToWin: 0,
		...tokensToWin === undefined ? {} : { tokensToWin }
	};
}

/**
 * A player whose token cap only lets the given amount through
 */
function playerTaking(tokensLetThrough: number): Player & { addTokensAndGetActualGain: ReturnType<typeof vi.fn> } {
	const player = {
		keycloakId: "newcomer",
		addTokensAndGetActualGain: vi.fn().mockResolvedValue(tokensLetThrough)
	} as unknown as Player & { addTokensAndGetActualGain: ReturnType<typeof vi.fn> };
	for (const method of ["addExperience", "addMoney", "addScore"] as const) {
		Object.assign(player, { [method]: vi.fn().mockResolvedValue(player) });
	}
	return player;
}

const missionInfo = { addGems: vi.fn().mockResolvedValue(undefined) } as unknown as PlayerMissionsInfo;

describe("token rewards of the completed missions", () => {
	it("grants the tokens of every rewarded mission at once", async () => {
		const player = playerTaking(7);
		const missions = [completed(4), completed(3), completed()];

		await MissionsController.updatePlayerStats(player, missionInfo, missions, []);

		expect(player.addTokensAndGetActualGain).toHaveBeenCalledWith(expect.objectContaining({
			amount: 7, reason: NumberChangeReason.MISSION_FINISHED
		}));
		expect(missions.map(mission => mission.tokensToWin)).toEqual([4, 3, undefined]);
	});

	it("announces only the tokens the cap let through", async () => {
		const player = playerTaking(5);
		const missions = [completed(4), completed(3)];

		await MissionsController.updatePlayerStats(player, missionInfo, missions, []);

		expect(missions.map(mission => mission.tokensToWin)).toEqual([4, 1]);
	});

	it("grants no token when no completed mission rewards some", async () => {
		const player = playerTaking(0);

		await MissionsController.updatePlayerStats(player, missionInfo, [completed()], []);

		expect(player.addTokensAndGetActualGain).not.toHaveBeenCalled();
	});
});
