import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { Op } from "sequelize";
import { LogsDatabase } from "../../../src/core/database/logs/LogsDatabase";
import { LogsReadRequests } from "../../../src/core/database/logs/LogsReadRequests";
import { LogsPossibilities } from "../../../src/core/database/logs/models/LogsPossibilities";
import { LogsPlayers } from "../../../src/core/database/logs/models/LogsPlayers";
import { LogsPlayersPossibilities } from "../../../src/core/database/logs/models/LogsPlayersPossibilities";

const LOG_PLAYER_ID = 12;

function lastLog(introVariant: string | null): void {
	vi.spyOn(LogsPlayersPossibilities, "findOne").mockResolvedValue({
		possibilityId: 31, date: 1_700_000_000, introVariant
	} as LogsPlayersPossibilities);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("LogsDatabase.logBigEvent", () => {
	const logs = Object.create(LogsDatabase.prototype) as LogsDatabase;

	beforeEach(() => {
		vi.spyOn(LogsDatabase, "findOrCreatePlayer").mockResolvedValue({ id: LOG_PLAYER_ID } as LogsPlayers);
		vi.spyOn(LogsPossibilities, "findOrCreate").mockResolvedValue([{ id: 31 } as LogsPossibilities, false]);
		vi.spyOn(LogsPlayersPossibilities, "create").mockResolvedValue({} as LogsPlayersPossibilities);
	});

	it("logs the intro variant the outcome leaves with it", async () => {
		await logs.logBigEvent("explorer", 20, "skip", {
			id: "3", introVariant: "newRecruit"
		});

		expect(LogsPossibilities.findOrCreate).toHaveBeenCalledWith({
			where: {
				bigEventId: 20, possibilityName: "skip", issueIndex: 3
			}
		});
		expect(LogsPlayersPossibilities.create).toHaveBeenCalledWith(expect.objectContaining({
			playerId: LOG_PLAYER_ID, possibilityId: 31, introVariant: "newRecruit"
		}));
	});

	it("logs no variant for an outcome that leaves none, which wipes the previous one", async () => {
		await logs.logBigEvent("explorer", 20, "end", { id: "0" });

		expect(LogsPossibilities.findOrCreate).toHaveBeenCalledWith({
			where: {
				bigEventId: 20, possibilityName: null, issueIndex: 0
			}
		});
		expect(LogsPlayersPossibilities.create).toHaveBeenCalledWith(expect.objectContaining({ introVariant: null }));
	});
});

describe("LogsReadRequests, last time the player got a big event", () => {
	beforeEach(() => {
		vi.spyOn(LogsPossibilities, "findAll").mockResolvedValue([{ id: 31 }, { id: 32 }] as LogsPossibilities[]);
		vi.spyOn(LogsPlayers, "findOne").mockResolvedValue({ id: LOG_PLAYER_ID } as LogsPlayers);
	});

	it("gives the intro variant logged with the last outcome of the event", async () => {
		lastLog("newRecruit");

		await expect(LogsReadRequests.getLastEventIntroVariant("explorer", 20)).resolves.toBe("newRecruit");
		expect(LogsPossibilities.findAll).toHaveBeenCalledWith({ where: { bigEventId: 20 } });
		expect(LogsPlayersPossibilities.findOne).toHaveBeenCalledWith({
			order: [["date", "DESC"]],
			where: {
				possibilityId: { [Op.in]: [31, 32] },
				playerId: LOG_PLAYER_ID
			}
		});
	});

	it("gives no variant when the last outcome left none", async () => {
		lastLog(null);

		await expect(LogsReadRequests.getLastEventIntroVariant("explorer", 20)).resolves.toBeNull();
	});

	it("gives no variant to a player who never got the event or is unknown to the logs", async () => {
		vi.spyOn(LogsPlayersPossibilities, "findOne").mockResolvedValue(null);
		await expect(LogsReadRequests.getLastEventIntroVariant("explorer", 20)).resolves.toBeNull();

		vi.spyOn(LogsPlayers, "findOne").mockResolvedValue(null);
		await expect(LogsReadRequests.getLastEventIntroVariant("explorer", 20)).resolves.toBeNull();
	});

	it("still gives the date of the last time the player got the event", async () => {
		lastLog(null);

		await expect(LogsReadRequests.getLastEventDate("explorer", 20)).resolves.toEqual(new Date(1_700_000_000_000));
	});
});
