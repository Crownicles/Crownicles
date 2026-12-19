import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, createNoopLogsDatabase, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { Effect } from "../../../Lib/src/types/Effect";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";

type LocksModule = typeof import("../../../Lib/src/locks/withLockedEntities");
type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type MissionsInfoModelModule = typeof import("../../src/core/database/game/models/PlayerMissionsInfo");
type ReportModule = typeof import("../../src/core/report/ReportBigEventService");
type EventModule = typeof import("../../src/data/BigEvent");
type MapCacheModule = typeof import("../../src/core/maps/MapCache");
type MaterialModule = typeof import("../../src/core/database/game/models/Material");
type OutcomeModule = typeof import("../../src/data/events/PossibilityOutcome");

const N_CONCURRENT = 20;
const MONEY_DELTA = 10;

/**
 * Race coverage for the `applyLockedOutcomeUnderLock` body in
 * {@link ReportBigEventService.doPossibility}: race N concurrent
 * outcome applications under
 * `withLockedEntities([Player, PlayerMissionsInfo])` and assert that
 * every money delta lands (no lost writes), which mirrors the safety
 * invariant of `#3760` — the bug that motivated wrapping the outcome
 * application in a row-level lock in the first place.
 *
 * The time gain cases also run the actual locked outcome, including mission resynchronisation.
 */
describe("doPossibility locked outcome race", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let locks: LocksModule;
	let playerMod: PlayerModelModule;
	let missionsInfoMod: MissionsInfoModelModule;

	beforeAll(async () => {
		env = await setupCoreForTests("dopossibilitylock");
		const { MapCache } = loadProductionModule<MapCacheModule>("core/maps/MapCache");
		MapCache.pveIslandMapLinks = [];
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		locks = loadProductionModule<LocksModule>("../../Lib/src/locks/withLockedEntities");
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		missionsInfoMod = loadProductionModule<MissionsInfoModelModule>("core/database/game/models/PlayerMissionsInfo");
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await env.crownicles.gameDatabase.sequelize.models.InventorySlot.destroy({ truncate: true, force: true });
			await PlayerMissionsInfo.destroy({ truncate: true, force: true });
			await Player.destroy({ truncate: true, force: true });
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await pinInertDailyMission(env);
	});

	async function createTraveller(keycloakId: string): Promise<PlayerType> {
		const player = await Player.create({
			keycloakId,
			karma: 0,
			level: 50,
			health: 50,
			effectId: Effect.NO_EFFECT.id,
			mapLinkId: 1
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		for (const itemCategory of [ItemCategory.WEAPON, ItemCategory.ARMOR, ItemCategory.POTION, ItemCategory.OBJECT]) {
			await env.crownicles.gameDatabase.sequelize.models.InventorySlot.create({
				playerId: player.id, slot: 0, itemCategory, itemId: 0, itemLevel: 1
			});
		}
		return player;
	}

	it("only rewards one of two consumers of the last leather", async () => {
		const player = await createTraveller("last-leather");
		const { Materials } = loadProductionModule<MaterialModule>("core/database/game/models/Material");
		const { applyPossibilityOutcome } = loadProductionModule<OutcomeModule>("data/events/PossibilityOutcome");
		const { BigEventDataController } = loadProductionModule<EventModule>("data/BigEvent");
		const outcome = BigEventDataController.instance.getById(62)?.getOutcome("searchPatures", "12");
		if (!outcome) {
			throw new Error("Missing event 62.searchPatures.12");
		}
		await Materials.giveMaterial(player.id, 29, 1);
		const consume = () => locks.withLockedEntities([
			playerMod.Player.lockKey(player.id),
			missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
		] as const, ([locked]) => applyPossibilityOutcome({
			eventId: 62, possibilityName: "searchPatures", outcome: ["12", outcome], time: 60
		}, locked, { frontEndOrigin: "test", frontEndSubOrigin: "test" }, []));
		const results = await Promise.allSettled([consume(), consume()]);
		expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
		expect(results.find(result => result.status === "rejected")?.reason.message).toContain("no longer owns the materials");
		await player.reload();
		expect(player.karma).toBe(3);
		expect((await Materials.getPlayerMaterials(player.id)).some(material => material.quantity > 0)).toBe(false);
	});

	it.each([true, false])("persists the time gain and publishes its trace only on commit (commit=%s)", async commit => {
		const logs: string[] = [];
		env.crownicles.setLogsDatabaseForTests(createNoopLogsDatabase(method => logs.push(method)));
		const report = loadProductionModule<ReportModule>("core/report/ReportBigEventService");
		const { BigEventDataController } = loadProductionModule<EventModule>("data/BigEvent");
		const player = await createTraveller("time-gain");
		const event = BigEventDataController.instance.getById(64);
		const possibility = (await event?.getPossibilities(player))?.find(([name]) => name === "accept");
		if (!event || !possibility) {
			throw new Error("Missing event 64.accept");
		}
		const response: CrowniclesPacket[] = [];
		const execution = locks.withLockedEntities([
			playerMod.Player.lockKey(player.id),
			missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
		] as const, async () => {
			await report.applyOutcomeUnderLocks(player, {
				event,
				possibility,
				randomOutcome: ["2", possibility[1].outcomes["2"]],
				time: 60,
				eventStartDate: new Date(),
				nextIntroVariant: undefined
			}, { frontEndOrigin: "test", frontEndSubOrigin: "test" }, response);
			expect(response).toHaveLength(0);
			expect(logs).not.toContain("logBigEvent");
			if (!commit) {
				throw new Error("rollback outcome");
			}
		});
		if (commit) {
			await execution;
		}
		else {
			await expect(execution).rejects.toThrow("rollback outcome");
		}
		await player.reload();
		expect(player.pendingTimeGain).toBe(commit ? "64.accept.2" : null);
		expect(player.mapLinkId).toBe(commit ? 84 : 1);
		expect(response.length > 0).toBe(commit);
		expect(logs.filter(method => method === "logBigEvent")).toHaveLength(commit ? 1 : 0);
	});

	it(`serialises ${N_CONCURRENT} concurrent outcome applications — money is exact`, async () => {
		const player = await Player.create({
			keycloakId: "race-do-possibility-money",
			money: 0
		});
		// Pre-create the missions-info row so the lock body does not
		// race an INSERT, exactly as `doPossibility` does via
		// `PlayerMissionsInfos.getOfPlayer` before entering the lock.
		await PlayerMissionsInfo.create({ playerId: player.id });

		await runAllOrThrow(
			Array.from({ length: N_CONCURRENT }, () => locks.withLockedEntities(
				[
					playerMod.Player.lockKey(player.id),
					missionsInfoMod.PlayerMissionsInfo.lockKey(player.id)
				] as const,
				async ([lockedPlayer]) => {
					lockedPlayer.money += MONEY_DELTA;
					lockedPlayer.nextEvent = null;
					await lockedPlayer.save();
				}
			))
		);

		const fresh = await Player.findByPk(player.id);
		expect(fresh).toBeTruthy();
		expect(fresh!.money).toBe(N_CONCURRENT * MONEY_DELTA);
		expect(fresh!.nextEvent).toBeNull();
	});
});
