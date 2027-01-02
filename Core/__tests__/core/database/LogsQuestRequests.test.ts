import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { LogsFightsResults } from "../../../src/core/database/logs/models/LogsFightsResults";
import { LogsQuestRequests } from "../../../src/core/database/logs/requests/LogsQuestRequests";

function mockCount(count: number | string | undefined): ReturnType<typeof vi.fn> {
	const query = vi.fn().mockResolvedValue(count === undefined ? [] : [{ count }]);
	Object.defineProperty(LogsFightsResults, "sequelize", {
		configurable: true,
		value: { query }
	});
	return query;
}

describe("LogsQuestRequests", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("counts the ranked fights the player started, and no friendly fight", async () => {
		const query = mockCount("2");
		await expect(LogsQuestRequests.countRankedFightsSince("player-a", new Date())).resolves.toBe(2);

		const [sql] = query.mock.calls[0];
		expect(sql).toContain("fight.fightInitiatorId = player.id");
		expect(sql).toContain("fight.friendly = FALSE");
	});

	it("counts nothing for a player unknown to the logs", async () => {
		mockCount(undefined);
		await expect(LogsQuestRequests.countDifferentBossesBeatenSince("player-b", new Date())).resolves.toBe(0);
	});
});
