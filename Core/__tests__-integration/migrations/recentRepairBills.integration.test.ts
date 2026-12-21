import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import type {
	ModelStatic, QueryInterface
} from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";

type MigrationModule = typeof import("../../src/core/database/game/migrations/097-recent-repair-bills");

describe("migration 097: the repair bills of the last big events replace the single remembered bill", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let migration: MigrationModule;
	let queryInterface: QueryInterface;

	beforeAll(async () => {
		env = await setupCoreForTests("recentrepairbills");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		migration = loadProductionModule<MigrationModule>("core/database/game/migrations/097-recent-repair-bills");
		queryInterface = env.crownicles.gameDatabase.sequelize.getQueryInterface() as QueryInterface;
	});

	afterAll(async () => {
		await env?.teardown();
	});

	it("keeps the remembered bill as the first of the window, and nothing for a player without one", async () => {
		const remembered = await Player.create({ keycloakId: "migration-remembered-bill" });
		const noBill = await Player.create({ keycloakId: "migration-no-bill" });

		await migration.down({ context: queryInterface });
		await queryInterface.sequelize.query("UPDATE players SET repairBillMemory = 1234, repairBillMemoryAge = 2 WHERE id = :id", {
			replacements: { id: remembered.id }
		});
		await migration.up({ context: queryInterface });

		await remembered.reload();
		expect(remembered.recentRepairBills).toBe("1234");
		await noBill.reload();
		expect(noBill.recentRepairBills).toBe("");
	});
});
