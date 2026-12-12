import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import { PetFood } from "../../../Lib/src/types/PetFood";

type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type PlayerAlterationsModule = typeof import("../../src/core/alterations/PlayerAlterations");
type HungryRationModule = typeof import("../../src/core/alterations/HungryRation");

const MINUTE_MS = 60_000;
const RACE_ROUNDS = 5;
const CONCURRENT_FEEDS = 3;

describe("rations given at the same time by a hungry player", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let playerMod: PlayerModelModule;
	let alterations: PlayerAlterationsModule;
	let hungryRation: HungryRationModule;

	beforeAll(async () => {
		env = await setupCoreForTests("hungryrationrace");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		alterations = loadProductionModule<PlayerAlterationsModule>("core/alterations/PlayerAlterations");
		hungryRation = loadProductionModule<HungryRationModule>("core/alterations/HungryRation");
		await pinInertDailyMission(env);
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await PlayerMissionsInfo.destroy({ truncate: true, force: true });
			await Player.destroy({ truncate: true, force: true });
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
	});

	async function createStarvingPlayer(keycloakId: string): Promise<PlayerType> {
		const now = Date.now();
		const player = await Player.create({
			keycloakId,
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.STARVING.id,
			affectionStartDate: new Date(now - 10 * MINUTE_MS),
			affectionEndDate: new Date(now + 40 * MINUTE_MS),
			affectionLastsUntilTrigger: true
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		return player;
	}

	it("lets the character eat only one of them, the others go to the pet", async () => {
		for (let round = 0; round < RACE_ROUNDS; round++) {
			const player = await createStarvingPlayer(`hungry-ration-race-${round}`);
			const feeders = await runAllOrThrow(Array.from({ length: CONCURRENT_FEEDS }, () => playerMod.Player.findByPk(player.id))) as PlayerType[];
			const eaters: boolean[] = [];

			await runAllOrThrow(feeders.map(feeder => alterations.runUnderAlterationsLock(feeder, async locked => {
				const date = new Date();
				const eats = hungryRation.eatsPetRation(locked, date);
				eaters.push(eats);
				if (eats) {
					const response: CrowniclesPacket[] = [];
					await hungryRation.eatPetRationUnderLock(locked, PetFood.CANDY, {
						response, notify: true, date
					});
				}
			})));

			expect(eaters.filter(eats => eats)).toHaveLength(1);
			const fresh = await Player.findByPk(player.id);
			expect(fresh?.rationEatenAt).not.toBeNull();
			expect(fresh?.affectionId).toBe(Effect.STARVING.id);
		}
	});
});
