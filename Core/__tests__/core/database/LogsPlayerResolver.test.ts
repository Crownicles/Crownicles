import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { findOrCreateLogsPlayer } from "../../../src/core/database/logs/LogsPlayerResolver";
import { LogsPlayers } from "../../../src/core/database/logs/models/LogsPlayers";

describe("the row of a player in the logs", () => {
	afterEach(() => vi.restoreAllMocks());

	it("is searched once for simultaneous requests, then again later, even after a failure", async () => {
		const row = { id: 1 } as LogsPlayers;
		const search = vi.spyOn(LogsPlayers, "findOrCreate").mockResolvedValue([row, true]);
		expect(await Promise.all([
			findOrCreateLogsPlayer("hero"),
			findOrCreateLogsPlayer("hero"),
			findOrCreateLogsPlayer("other")
		])).toEqual([row, row, row]);
		expect(search).toHaveBeenCalledTimes(2);

		search.mockRejectedValueOnce(new Error("lost connection"));
		await expect(findOrCreateLogsPlayer("hero")).rejects.toThrow("lost connection");
		expect(await findOrCreateLogsPlayer("hero")).toBe(row);
	});

	it("does not exist without a player", async () => {
		expect(await findOrCreateLogsPlayer("")).toBeNull();
	});
});
