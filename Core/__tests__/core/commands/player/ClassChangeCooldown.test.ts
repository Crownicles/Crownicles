import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { classChangeCooldownUntil } from "../../../../src/commands/player/ClassChangeCooldown";
import { MissionSlots } from "../../../../src/core/database/game/models/MissionSlot";
import { LogsReadRequests } from "../../../../src/core/database/logs/LogsReadRequests";
import { ClassConstants } from "../../../../../Lib/src/constants/ClassConstants";
import type Player from "../../../../src/core/database/game/models/Player";
import { secondsToMilliseconds } from "../../../../../Lib/src/utils/TimeUtils";

const NOW = 1_800_000_000_000;
const GROUP = 0;
const COOLDOWN = secondsToMilliseconds(ClassConstants.TIME_BEFORE_CHANGE_CLASS[GROUP]);

function playerOfClass(classId: number): Player {
	return {
		id: 1, keycloakId: "player", class: classId
	} as Player;
}

function campaignMission(missionId: string, completed: boolean): void {
	vi.spyOn(MissionSlots, "getCampaignOfPlayer").mockResolvedValue({
		missionId, isCompleted: () => completed
	} as never);
}

describe("class change cooldown", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.spyOn(Date, "now").mockReturnValue(NOW);
		vi.spyOn(LogsReadRequests, "getLastTimeThePlayerHasEditedHisClass").mockResolvedValue(new Date(NOW - 1000));
	});

	it("lets a recruit on the class choice mission choose at once, even with an old class change in the logs", async () => {
		campaignMission("chooseClass", false);
		expect(await classChangeCooldownUntil(playerOfClass(ClassConstants.CLASSES_ID.RECRUIT), GROUP)).toBeNull();
	});

	it("keeps the cooldown of a recruit whose class choice mission is done", async () => {
		campaignMission("chooseClass", true);
		expect(await classChangeCooldownUntil(playerOfClass(ClassConstants.CLASSES_ID.RECRUIT), GROUP)).toBe(NOW - 1000 + COOLDOWN);
	});

	it("keeps the cooldown of a player who already has a class", async () => {
		const campaign = vi.spyOn(MissionSlots, "getCampaignOfPlayer");
		expect(await classChangeCooldownUntil(playerOfClass(4), GROUP)).toBe(NOW - 1000 + COOLDOWN);
		expect(campaign).not.toHaveBeenCalled();
	});

	it("lets a player change class once the cooldown is over", async () => {
		vi.spyOn(LogsReadRequests, "getLastTimeThePlayerHasEditedHisClass").mockResolvedValue(new Date(NOW - COOLDOWN - 1));
		expect(await classChangeCooldownUntil(playerOfClass(4), GROUP)).toBeNull();
	});
});
