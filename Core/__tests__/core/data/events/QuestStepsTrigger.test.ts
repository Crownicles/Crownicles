import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { verifyTrigger } from "../../../../src/data/events/BigEventTrigger";
import { getQuestProgress } from "../../../../src/core/quests/Quests";
import { QUEST_IDS } from "../../../../../Lib/src/constants/QuestConstants";
import type { BigEvent } from "../../../../src/data/BigEvent";
import type Player from "../../../../src/core/database/game/models/Player";

vi.mock("../../../../src/core/quests/Quests", () => ({
	getQuestProgress: vi.fn()
}));

const bigEvent = { id: 96 } as BigEvent;
const player = { level: 30 } as Player;

async function triggersAt(stepsDone: number): Promise<boolean> {
	vi.mocked(getQuestProgress).mockResolvedValue(stepsDone);
	return await verifyTrigger(bigEvent, {
		questSteps: {
			questId: QUEST_IDS.SEALED_LETTER, min: 5, max: 5
		}
	}, 1, player);
}

describe("big event trigger on the progress of a quest", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("waits for the steps before the event", async () => {
		expect(await triggersAt(4)).toBe(false);
	});

	it("triggers once the steps before the event are done", async () => {
		expect(await triggersAt(5)).toBe(true);
		expect(getQuestProgress).toHaveBeenCalledWith(player, QUEST_IDS.SEALED_LETTER);
	});

	it("is not played again once its own step is done", async () => {
		expect(await triggersAt(6)).toBe(false);
	});

	it("does not read the quest of an event that does not ask for it", async () => {
		expect(await verifyTrigger(bigEvent, {}, 1, player)).toBe(true);
		expect(getQuestProgress).not.toHaveBeenCalled();
	});
});
