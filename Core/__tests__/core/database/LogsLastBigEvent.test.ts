import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Op } from "sequelize";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { LogsPossibilities } from "../../../src/core/database/logs/models/LogsPossibilities";
import { LogsPlayers } from "../../../src/core/database/logs/models/LogsPlayers";
import { LogsPlayersPossibilities } from "../../../src/core/database/logs/models/LogsPlayersPossibilities";

// The outcomes of event 20 recorded in the logs: "end" is stored without a possibility name
const eventPossibilities = [
	{
		id: 31, possibilityName: "skip", issueIndex: 3
	},
	{
		id: 32, possibilityName: null, issueIndex: 1
	}
] as LogsPossibilities[];

function lastLog(possibilityId: number): void {
	vi.spyOn(LogsPlayersPossibilities, "findOne").mockResolvedValue({
		possibilityId, date: 1_700_000_000
	} as LogsPlayersPossibilities);
}

beforeEach(() => {
	vi.spyOn(LogsPossibilities, "findAll").mockResolvedValue(eventPossibilities);
	vi.spyOn(LogsPlayers, "findOne").mockResolvedValue({ id: 12 } as LogsPlayers);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("LogsReadRequests.getLastEventOutcome", () => {
	it("gives the choice and the outcome of the last time the player got the event", async () => {
		lastLog(31);

		await expect(LogsReadRequests.getLastEventOutcome("explorer", 20)).resolves.toEqual({
			possibilityName: "skip", outcomeId: "3"
		});
		expect(LogsPossibilities.findAll).toHaveBeenCalledWith({ where: { bigEventId: 20 } });
		expect(LogsPlayersPossibilities.findOne).toHaveBeenCalledWith({
			order: [["date", "DESC"]],
			where: {
				possibilityId: { [Op.in]: [31, 32] },
				playerId: 12
			}
		});
	});

	it("names the end possibility, logged without a name", async () => {
		lastLog(32);

		await expect(LogsReadRequests.getLastEventOutcome("explorer", 20)).resolves.toEqual({
			possibilityName: "end", outcomeId: "1"
		});
	});

	it("gives nothing to a player who never got the event", async () => {
		vi.spyOn(LogsPlayersPossibilities, "findOne").mockResolvedValue(null);

		await expect(LogsReadRequests.getLastEventOutcome("explorer", 20)).resolves.toBeNull();
	});

	it("gives nothing to a player unknown to the logs", async () => {
		vi.spyOn(LogsPlayers, "findOne").mockResolvedValue(null);

		await expect(LogsReadRequests.getLastEventOutcome("explorer", 20)).resolves.toBeNull();
	});
});

describe("LogsReadRequests.getLastEventDate", () => {
	it("still gives the date of the last time the player got the event", async () => {
		lastLog(31);

		await expect(LogsReadRequests.getLastEventDate("explorer", 20)).resolves.toEqual(new Date(1_700_000_000_000));
	});
});
