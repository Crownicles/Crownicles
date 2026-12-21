import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import { QueryInterface } from "sequelize";
import { MigrationNameChanger } from "../../src/database/MigrationNameChanger";
import { CrowniclesLogger } from "../../src/logs/CrowniclesLogger";

/**
 * A database whose migration table knows the given names
 */
function databaseKnowing(names: string[]): QueryInterface & { known: string[] } {
	const known = [...names];
	return {
		known,
		select: vi.fn((_model: unknown, _table: string, options: { where: { name: string } }) =>
			Promise.resolve(known.includes(options.where.name) ? [{ name: options.where.name }] : [])),
		bulkDelete: vi.fn((_table: string, where: { name: string }) => {
			known.splice(known.indexOf(where.name), 1);
			return Promise.resolve();
		})
	} as unknown as QueryInterface & { known: string[] };
}

describe("MigrationNameChanger", () => {
	beforeEach(() => {
		vi.spyOn(CrowniclesLogger, "info").mockImplementation(() => undefined);
	});

	it("forgets the former name of a migration the database already ran, so the migration stops", async () => {
		const database = databaseKnowing(["075-onboarding.js", "074-other.js"]);
		expect(await MigrationNameChanger.changeMigrationName(database, "075-onboarding.js")).toBe(true);
		expect(database.known).toEqual(["074-other.js"]);
	});

	it("lets a migration run when the database never ran it under its former name", async () => {
		const database = databaseKnowing(["074-other.js"]);
		expect(await MigrationNameChanger.changeMigrationName(database, "075-onboarding.js")).toBe(false);
		expect(database.known).toEqual(["074-other.js"]);
	});

	it("finds a migration renumbered several times under whichever former name the database knows", async () => {
		const database = databaseKnowing(["077-onboarding.js"]);
		expect(await MigrationNameChanger.changeMigrationNameFromAny(database, ["078-onboarding.js", "077-onboarding.js", "075-onboarding.js"])).toBe(true);
		expect(database.known).toEqual([]);
		expect(await MigrationNameChanger.changeMigrationNameFromAny(database, ["078-onboarding.js", "077-onboarding.js"])).toBe(false);
	});
});
