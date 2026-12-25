import {
	afterAll, beforeAll, describe, expect, it
} from "vitest";
import {
	DataTypes, ModelStatic, QueryInterface
} from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import { Effect } from "../../../Lib/src/types/Effect";

type MigrationModule = typeof import("../../src/core/database/game/migrations/092-player-affection-slot");

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// The database keeps whole seconds
const SECOND_MS = 1_000;

describe("migration 092: the affections of the players move to their own slot", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let migration: MigrationModule;
	let queryInterface: QueryInterface;

	beforeAll(async () => {
		env = await setupCoreForTests("affectionslot");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		migration = loadProductionModule<MigrationModule>("core/database/game/migrations/092-player-affection-slot");
		queryInterface = env.crownicles.gameDatabase.sequelize.getQueryInterface() as QueryInterface;
	});

	afterAll(async () => {
		await env?.teardown();
	});

	/**
	 * The migration reads the clock after the test did, by the time the rows and the columns took to be written: the
	 * recalibrated dates move by as much
	 */
	function expectClose(actual: Date | null | undefined, expected: number, elapsedMs: number): void {
		expect(Math.abs((actual?.valueOf() ?? 0) - expected)).toBeLessThan(elapsedMs + SECOND_MS);
	}

	it("keeps a running affection with its remaining time and recalibrates the travel, drops an affection over and leaves the activities", async () => {
		const now = Math.floor(Date.now() / 1000) * 1000;
		const hurt = await Player.create({
			keycloakId: "migration-hurt",
			effectId: Effect.HURT.id,
			effectDuration: 300,
			effectEndDate: new Date(now + HOUR_MS),
			startTravelDate: new Date(now - 5 * HOUR_MS)
		});
		const healed = await Player.create({
			keycloakId: "migration-healed",
			effectId: Effect.SICK.id,
			effectDuration: 120,
			effectEndDate: new Date(now - HOUR_MS),
			startTravelDate: new Date(now - 5 * HOUR_MS)
		});
		const inCity = await Player.create({
			keycloakId: "migration-in-city",
			effectId: Effect.LOST.id,
			effectDuration: 180,
			effectEndDate: new Date(now + 2 * HOUR_MS),
			startTravelDate: new Date(0),
			insideCity: true,
			cityArrivalDate: new Date(now - 2 * HOUR_MS)
		});
		const occupied = await Player.create({
			keycloakId: "migration-occupied",
			effectId: Effect.OCCUPIED.id,
			effectDuration: 60,
			effectEndDate: new Date(now + 30 * MINUTE_MS),
			startTravelDate: new Date(now - HOUR_MS)
		});

		// The columns are added again, on rows written before them
		await migration.down({ context: queryInterface });
		await migration.up({ context: queryInterface });
		const elapsedMs = Date.now() - now;

		await hurt.reload();
		expect(hurt.effectId).toBe(Effect.NO_EFFECT.id);
		expect(hurt.effectDuration).toBe(0);
		expect(hurt.affectionId).toBe(Effect.HURT.id);
		expect(hurt.affectionEndDate?.valueOf()).toBe(now + HOUR_MS);
		expect(hurt.affectionStartDate?.valueOf()).toBe(now + HOUR_MS - 300 * MINUTE_MS);
		expect(hurt.affectionLastsUntilTrigger).toBe(false);
		expect(hurt.affectionHealthLost).toBe(0);

		// One hour travelled before the affection paused the trip: the player resumes from there
		expectClose(hurt.startTravelDate, now - HOUR_MS, elapsedMs);

		await healed.reload();
		expect(healed.effectId).toBe(Effect.NO_EFFECT.id);
		expect(healed.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(healed.affectionEndDate).toBeNull();

		// Three hours travelled, the two hours of the affection aside
		expectClose(healed.startTravelDate, now - 3 * HOUR_MS, elapsedMs);

		await inCity.reload();
		expect(inCity.affectionId).toBe(Effect.LOST.id);
		expect(inCity.startTravelDate.valueOf()).toBe(0);

		// One hour in the city before the affection
		expectClose(inCity.cityArrivalDate, now - HOUR_MS, elapsedMs);

		await occupied.reload();
		expect(occupied.effectId).toBe(Effect.OCCUPIED.id);
		expect(occupied.effectEndDate.valueOf()).toBe(now + 30 * MINUTE_MS);
		expect(occupied.affectionId).toBe(Effect.NO_EFFECT.id);
	});

	it("advances the notification of the arrival with the trip, only when the affection was still running", async () => {
		const now = Math.floor(Date.now() / 1000) * 1000;
		const arrival = now + 5 * HOUR_MS;
		const notifications = env.crownicles.gameDatabase.sequelize.models.ScheduledReportNotification;
		const [running, over] = await Promise.all([HOUR_MS, -HOUR_MS].map((endOffset, index) => Player.create({
			keycloakId: `migration-notified-${index}`,
			effectId: Effect.INJURED.id,
			effectDuration: 180,
			effectEndDate: new Date(now + endOffset),
			startTravelDate: new Date(now - 5 * HOUR_MS)
		})));
		await notifications.destroy({ where: {} });
		await notifications.bulkCreate([running, over].map(player => ({
			playerId: player.id, keycloakId: player.keycloakId, mapId: 1, scheduledAt: new Date(arrival)
		})));

		await migration.down({ context: queryInterface });
		await migration.up({ context: queryInterface });
		const elapsedMs = Date.now() - now;

		const scheduledAt = async (player: PlayerType): Promise<Date> =>
			(await notifications.findOne({ where: { playerId: player.id }, rejectOnEmpty: true })).get("scheduledAt") as Date;
		expectClose(await scheduledAt(running), arrival - HOUR_MS, elapsedMs);
		expect((await scheduledAt(over)).valueOf()).toBe(arrival);
	});

	it("can be run again after stopping between two columns", async () => {
		await migration.down({ context: queryInterface });
		await queryInterface.addColumn("players", "affectionId", {
			type: DataTypes.STRING(32), // eslint-disable-line new-cap
			allowNull: false,
			defaultValue: Effect.NO_EFFECT.id
		});

		await migration.up({ context: queryInterface });

		expect(Object.keys(await queryInterface.describeTable("players"))).toEqual(expect.arrayContaining([
			"affectionId",
			"affectionStartDate",
			"affectionEndDate",
			"affectionLastsUntilTrigger",
			"affectionHealthLost",
			"affectionInheritedFrom"
		]));
	});

	it("moves no player when one of them cannot be moved, then moves them all when run again", async () => {
		const now = Math.floor(Date.now() / 1000) * 1000;
		const [first, second] = await Promise.all(["migration-first", "migration-second"].map(keycloakId => Player.create({
			keycloakId,
			effectId: Effect.HURT.id,
			effectDuration: 300,
			effectEndDate: new Date(now + HOUR_MS),
			startTravelDate: new Date(now - 5 * HOUR_MS)
		})));
		await migration.down({ context: queryInterface });
		const sequelize = env.crownicles.gameDatabase.sequelize;
		await sequelize.query(`
			CREATE TRIGGER refuseSecondMove BEFORE UPDATE ON players FOR EACH ROW
			BEGIN
				IF OLD.id = ${second.id} THEN
					SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'refused move';
				END IF;
			END
		`);

		try {
			await expect(migration.up({ context: queryInterface })).rejects.toThrow("refused move");
		}
		finally {
			await sequelize.query("DROP TRIGGER refuseSecondMove");
		}
		await first.reload();
		expect(first.effectId).toBe(Effect.HURT.id);
		expect(first.affectionId).toBe(Effect.NO_EFFECT.id);

		await migration.up({ context: queryInterface });

		await first.reload();
		await second.reload();
		expect([first.affectionId, second.affectionId]).toEqual([Effect.HURT.id, Effect.HURT.id]);
	});
});
