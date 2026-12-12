import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, loadProductionModule, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { DailyMission as DailyMissionType } from "../../src/core/database/game/models/DailyMission";
import type { MissionSlot as MissionSlotType } from "../../src/core/database/game/models/MissionSlot";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import { ALTERATION_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";

type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type PlayerAlterationsModule = typeof import("../../src/core/alterations/PlayerAlterations");
type PlayerAlterationEndedPacketModule = typeof import("../../../Lib/src/packets/events/PlayerAlterationEndedPacket");

const HOUR_MS = 3_600_000;
const RACE_ROUNDS = 5;

describe("an affection cured while it ends naturally", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let DailyMission: ModelStatic<DailyMissionType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let playerMod: PlayerModelModule;
	let alterations: PlayerAlterationsModule;
	let endedPacketModule: PlayerAlterationEndedPacketModule;

	beforeAll(async () => {
		env = await setupCoreForTests("affectioncurerace");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		DailyMission = env.crownicles.gameDatabase.sequelize.models.DailyMission as ModelStatic<DailyMissionType>;
		MissionSlot = env.crownicles.gameDatabase.sequelize.models.MissionSlot as ModelStatic<MissionSlotType>;
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		alterations = loadProductionModule<PlayerAlterationsModule>("core/alterations/PlayerAlterations");
		endedPacketModule = loadProductionModule<PlayerAlterationEndedPacketModule>("../../Lib/src/packets/events/PlayerAlterationEndedPacket");
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			await DailyMission.destroy({ truncate: true, force: true });
			await MissionSlot.destroy({ truncate: true, force: true });
			await PlayerMissionsInfo.destroy({ truncate: true, force: true });
			await Player.destroy({ truncate: true, force: true });
		}
		finally {
			await env.crownicles.gameDatabase.sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await DailyMission.create({
			id: 0,
			missionId: "doReports",
			missionObjective: 100,
			missionVariant: 0,
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0,
			lastDate: new Date()
		});
	});

	async function createDuePlayer(keycloakId: string): Promise<PlayerType> {
		const now = Date.now();
		const player = await Player.create({
			keycloakId,
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.HURT.id,
			affectionStartDate: new Date(now - 6 * HOUR_MS),
			affectionEndDate: new Date(now - HOUR_MS),
			affectionLastsUntilTrigger: false
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		await MissionSlot.create({
			playerId: player.id,
			missionId: "recoverAlteration",
			missionVariant: 0,
			missionObjective: 100,
			numberDone: 0,
			expiresAt: new Date(now + HOUR_MS),
			gemsToWin: 0,
			xpToWin: 0,
			pointsToWin: 0,
			moneyToWin: 0
		});
		return player;
	}

	it("ends the affection exactly once, counted and told once", async () => {
		for (let round = 0; round < RACE_ROUNDS; round++) {
			const player = await createDuePlayer(`affection-race-${round}`);
			const [curingPlayer, endingPlayer] = await runAllOrThrow([
				playerMod.Player.findByPk(player.id),
				playerMod.Player.findByPk(player.id)
			]) as [PlayerType, PlayerType];
			const responses: CrowniclesPacket[][] = [[], []];

			await runAllOrThrow([
				alterations.runUnderAlterationsLock(curingPlayer, async locked => {
					await alterations.cureAffectionUnderLock(locked, ALTERATION_REMEDIES.BED, {
						response: responses[0], notify: true
					});
				}),
				alterations.runUnderAlterationsLock(endingPlayer, locked => alterations.endFinishedAlterationsUnderLock(locked, {
					response: responses[1], notify: true
				}))
			]);

			const fresh = await Player.findByPk(player.id);
			expect(fresh?.affectionId).toBe(Effect.NO_EFFECT.id);
			const mission = await MissionSlot.findOne({
				where: {
					playerId: player.id, missionId: "recoverAlteration"
				}
			});
			expect(mission?.numberDone).toBe(1);
			const endPackets = responses.flat().filter(packet => packet instanceof endedPacketModule.PlayerAlterationEndedPacket);
			expect(endPackets).toHaveLength(1);
		}
	});
});
