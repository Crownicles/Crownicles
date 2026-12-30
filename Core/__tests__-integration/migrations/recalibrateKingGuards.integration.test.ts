import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import {
	ModelStatic, QueryInterface
} from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { KingGuardState as KingGuardStateType } from "../../src/core/database/game/models/KingGuardState";
import { KingGuardDataController } from "../../src/data/KingGuard";

type MigrationModule = typeof import("../../src/core/database/game/migrations/105-recalibrate-king-guards");

const UNKNOWN_GUARD_ID = 60_000;

describe("migration 105: the king guards get their new initial rating", () => {
	let env: CoreTestEnvironment;
	let KingGuardState: ModelStatic<KingGuardStateType>;
	let migration: MigrationModule;
	let queryInterface: QueryInterface;

	beforeAll(async () => {
		env = await setupCoreForTests("recalibrateguards");
		KingGuardState = env.crownicles.gameDatabase.sequelize.models.KingGuardState as ModelStatic<KingGuardStateType>;
		migration = loadProductionModule<MigrationModule>("core/database/game/migrations/105-recalibrate-king-guards");
		queryInterface = env.crownicles.gameDatabase.sequelize.getQueryInterface() as QueryInterface;
		await KingGuardState.destroy({ where: {} });
	});

	afterAll(async () => {
		await env?.teardown();
	});

	it("does nothing on an empty table", async () => {
		await migration.up({ context: queryInterface });

		expect(await KingGuardState.count()).toBe(0);
	});

	it("replaces the ratings, keeps the records and leaves the guards missing from the library", async () => {
		await KingGuardState.bulkCreate([
			{
				id: 1, glory: 1, wins: 3, losses: 2, draws: 1
			},
			{
				id: 2, glory: 1
			},
			{
				id: UNKNOWN_GUARD_ID, glory: 1
			}
		]);

		await migration.up({ context: queryInterface });

		const [first, second, unknown] = await KingGuardState.findAll({ order: [["id", "ASC"]] });
		expect(first).toMatchObject({
			glory: KingGuardDataController.instance.getById(1)?.initialGlory, wins: 3, losses: 2, draws: 1
		});
		expect(second.glory).toBe(KingGuardDataController.instance.getById(2)?.initialGlory);
		expect(unknown.glory).toBe(1);
	});
});
