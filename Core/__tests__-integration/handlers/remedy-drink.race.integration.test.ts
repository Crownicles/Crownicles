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
import type { InventorySlot as InventorySlotType } from "../../src/core/database/game/models/InventorySlot";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import { Effect } from "../../../Lib/src/types/Effect";
import { COOKED_REMEDIES } from "../../../Lib/src/constants/AlterationConstants";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";

type PlayerModelModule = typeof import("../../src/core/database/game/models/Player");
type PlayerAlterationsModule = typeof import("../../src/core/alterations/PlayerAlterations");
type CookedRemediesModule = typeof import("../../src/core/alterations/CookedRemedies");
type PlayerAlterationEndedPacketModule = typeof import("../../../Lib/src/packets/events/PlayerAlterationEndedPacket");
type CommandDrinkPacketModule = typeof import("../../../Lib/src/packets/commands/CommandDrinkPacket");

const HOUR_MS = 3_600_000;
const N_CONCURRENT = 5;
const REMEDY_SLOT = 1;

/**
 * A remedy chosen several times at once (button mashing, or the « Se soigner » menu next to /drink) is drunk under the
 * player and missions locks: the affection is cured once, by one remedy, counted and told once, and the other drinks
 * are refused since nothing is left to cure
 */
describe("a remedy drunk several times at once", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let DailyMission: ModelStatic<DailyMissionType>;
	let MissionSlot: ModelStatic<MissionSlotType>;
	let InventorySlot: ModelStatic<InventorySlotType>;
	let playerMod: PlayerModelModule;
	let alterations: PlayerAlterationsModule;
	let remedies: CookedRemediesModule;
	let endedPacketModule: PlayerAlterationEndedPacketModule;
	let drinkPacketModule: CommandDrinkPacketModule;

	beforeAll(async () => {
		env = await setupCoreForTests("remedydrinkrace");
		Player = env.crownicles.gameDatabase.sequelize.models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = env.crownicles.gameDatabase.sequelize.models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		DailyMission = env.crownicles.gameDatabase.sequelize.models.DailyMission as ModelStatic<DailyMissionType>;
		MissionSlot = env.crownicles.gameDatabase.sequelize.models.MissionSlot as ModelStatic<MissionSlotType>;
		InventorySlot = env.crownicles.gameDatabase.sequelize.models.InventorySlot as ModelStatic<InventorySlotType>;
		playerMod = loadProductionModule<PlayerModelModule>("core/database/game/models/Player");
		alterations = loadProductionModule<PlayerAlterationsModule>("core/alterations/PlayerAlterations");
		remedies = loadProductionModule<CookedRemediesModule>("core/alterations/CookedRemedies");
		endedPacketModule = loadProductionModule<PlayerAlterationEndedPacketModule>("../../Lib/src/packets/events/PlayerAlterationEndedPacket");
		drinkPacketModule = loadProductionModule<CommandDrinkPacketModule>("../../Lib/src/packets/commands/CommandDrinkPacket");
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
			await InventorySlot.destroy({ truncate: true, force: true });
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

	async function createSickPlayerWithTwoHerbalTeas(herbalTeaId: number): Promise<PlayerType> {
		const now = Date.now();
		const player = await Player.create({
			keycloakId: "remedy-drink-race",
			effectId: Effect.NO_EFFECT.id,
			affectionId: Effect.SICK.id,
			affectionStartDate: new Date(now - HOUR_MS),
			affectionEndDate: new Date(now + HOUR_MS),
			affectionLastsUntilTrigger: true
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
		await InventorySlot.bulkCreate([0, REMEDY_SLOT].map(slot => ({
			playerId: player.id,
			slot,
			itemCategory: ItemCategory.POTION,
			itemId: herbalTeaId,
			itemLevel: 0,
			itemEnchantmentId: null
		})));
		return player;
	}

	it("cures the affection exactly once, with a single remedy", async () => {
		const herbalTea = remedies.getRemedyPotion(COOKED_REMEDIES.HERBAL_TEA);
		const player = await createSickPlayerWithTwoHerbalTeas(herbalTea.id);
		const drinkers = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () => playerMod.Player.findByPk(player.id))) as PlayerType[];
		const responses: CrowniclesPacket[][] = drinkers.map(() => []);

		await runAllOrThrow(drinkers.map((drinker, index) => alterations.runUnderAlterationsLock(drinker, locked => remedies.drinkRemedyUnderLock(locked, {
			slot: REMEDY_SLOT,
			potion: herbalTea
		}, {
			response: responses[index],
			notify: true
		}))));

		const fresh = await Player.findByPk(player.id);
		expect(fresh?.affectionId).toBe(Effect.NO_EFFECT.id);
		const heldTeas = await InventorySlot.count({
			where: {
				playerId: player.id, itemCategory: ItemCategory.POTION, itemId: herbalTea.id
			}
		});
		expect(heldTeas).toBe(1);
		const mission = await MissionSlot.findOne({
			where: {
				playerId: player.id, missionId: "recoverAlteration"
			}
		});
		expect(mission?.numberDone).toBe(1);
		const packets = responses.flat();
		expect(packets.filter(packet => packet instanceof endedPacketModule.PlayerAlterationEndedPacket)).toHaveLength(1);
		expect(packets.filter(packet => packet instanceof drinkPacketModule.CommandDrinkPacketRes)).toHaveLength(1);
		expect(packets.filter(packet => packet instanceof drinkPacketModule.CommandDrinkUselessRemedy)).toHaveLength(N_CONCURRENT - 1);
	});
});
