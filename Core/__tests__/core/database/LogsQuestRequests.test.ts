import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { QueryTypes } from "sequelize";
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

	it("counts the ranked fights the player started and won, and no friendly fight", async () => {
		const query = mockCount("2");
		await expect(LogsQuestRequests.countInitiatedRankedFightWins("player-a")).resolves.toBe(2);

		const [sql, options] = query.mock.calls[0];
		expect(sql).toContain("player.id = fight.fightInitiatorId");
		expect(sql).toContain("fight.friendly = FALSE");
		expect(options).toEqual({
			replacements: {
				keycloakId: "player-a", fightWonByInitiator: 1
			},
			type: QueryTypes.SELECT
		});
	});

	it("finds a guild the player joined or founded, even one they left", async () => {
		const query = mockCount(1);
		await expect(LogsQuestRequests.hasEverBeenInAGuild("player-a")).resolves.toBe(true);
		expect(query.mock.calls[0][0]).toContain("guildJoin.addedId = player.id");
		expect(query.mock.calls[0][0]).toContain("guildCreation.creatorId = player.id");

		mockCount(0);
		await expect(LogsQuestRequests.hasEverBeenInAGuild("player-a")).resolves.toBe(false);
	});

	it("counts the island fights of a player, and none for a player unknown to the logs", async () => {
		mockCount(3);
		await expect(LogsQuestRequests.countPveFights("player-a")).resolves.toBe(3);

		mockCount(undefined);
		await expect(LogsQuestRequests.countPveFights("player-b")).resolves.toBe(0);
	});
});
