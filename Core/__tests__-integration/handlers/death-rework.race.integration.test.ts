import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import type { ModelStatic } from "sequelize";
import {
	CoreTestEnvironment, createNoopLogsDatabase, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player as PlayerType } from "../../src/core/database/game/models/Player";
import type { PlayerMissionsInfo as PlayerMissionsInfoType } from "../../src/core/database/game/models/PlayerMissionsInfo";
import type { InventorySlot as InventorySlotType } from "../../src/core/database/game/models/InventorySlot";
import type { CrowniclesPacket } from "../../../Lib/src/packets/CrowniclesPacket";
import type { CommandReportNotaryDebtRepaidRes } from "../../../Lib/src/packets/commands/CommandReportPacket";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { NumberChangeReason } from "../../../Lib/src/constants/LogsConstants";
import { Effect } from "../../../Lib/src/types/Effect";

type PlayerAlterationsModule = typeof import("../../src/core/alterations/PlayerAlterations");
type RespawnModule = typeof import("../../src/core/death/Respawn");
type RepairBillModule = typeof import("../../src/core/death/RepairBill");
type NotaryModule = typeof import("../../src/core/report/ReportCityNotaryService");
type InventorySlotModule = typeof import("../../src/core/database/game/models/InventorySlot");
type RecoveryNotificationsModule = typeof import("../../src/core/death/RecoveryNotifications");
type PacketUtilsModule = typeof import("../../src/core/utils/PacketUtils");
type PlayerLockModule = typeof import("../../src/core/utils/withLockedPlayerAndMissions");

const HOUR_MS = 3_600_000;
const N_CONCURRENT = 10;
const RARE_WEAPON_ID = 1;
const START_MONEY = 50_000;
const START_SCORE = 100_000;

function packetsNamed(responses: CrowniclesPacket[][], name: string): CrowniclesPacket[] {
	return responses.flat().filter(packet => packet.constructor.name === name);
}

/**
 * Race coverage of the death rework (#5189): /respawn and the repayment of the debt at the notary both read and
 * write the money, the debt and the score of the player under the lock of their row
 */
describe("death rework races", () => {
	let env: CoreTestEnvironment;
	let Player: ModelStatic<PlayerType>;
	let PlayerMissionsInfo: ModelStatic<PlayerMissionsInfoType>;
	let InventorySlot: ModelStatic<InventorySlotType>;
	let respawn: RespawnModule;
	let repairBill: RepairBillModule;
	let notary: NotaryModule;
	let inventorySlots: InventorySlotModule;
	let recoveryNotifications: RecoveryNotificationsModule;
	let packetUtils: PacketUtilsModule;
	let playerLock: PlayerLockModule;
	const logs: string[] = [];

	beforeAll(async () => {
		env = await setupCoreForTests("deathrework");
		env.crownicles.setLogsDatabaseForTests(createNoopLogsDatabase(method => logs.push(method)));
		playerLock = loadProductionModule<PlayerLockModule>("core/utils/withLockedPlayerAndMissions");
		const models = env.crownicles.gameDatabase.sequelize.models;
		Player = models.Player as ModelStatic<PlayerType>;
		PlayerMissionsInfo = models.PlayerMissionsInfo as ModelStatic<PlayerMissionsInfoType>;
		InventorySlot = models.InventorySlot as ModelStatic<InventorySlotType>;
		respawn = loadProductionModule<RespawnModule>("core/death/Respawn");
		repairBill = loadProductionModule<RepairBillModule>("core/death/RepairBill");
		notary = loadProductionModule<NotaryModule>("core/report/ReportCityNotaryService");
		inventorySlots = loadProductionModule<InventorySlotModule>("core/database/game/models/InventorySlot");
		recoveryNotifications = loadProductionModule<RecoveryNotificationsModule>("core/death/RecoveryNotifications");
		packetUtils = loadProductionModule<PacketUtilsModule>("core/utils/PacketUtils");
	});

	afterAll(async () => {
		await env?.teardown();
	});

	beforeEach(async () => {
		logs.length = 0;
		const sequelize = env.crownicles.gameDatabase.sequelize;
		await sequelize.query("SET FOREIGN_KEY_CHECKS = 0");
		try {
			for (const model of [InventorySlot, PlayerMissionsInfo, Player]) {
				await model.destroy({
					truncate: true, force: true
				});
			}
		}
		finally {
			await sequelize.query("SET FOREIGN_KEY_CHECKS = 1");
		}
		await pinInertDailyMission(env);
	});

	async function createPlayer(fields: Partial<Pick<PlayerType, "money" | "debt" | "score" | "level" | "effectId">>): Promise<PlayerType> {
		const player = await Player.create({
			keycloakId: `death-rework-${Date.now()}`,
			mapLinkId: 1,
			startTravelDate: new Date(),
			...fields
		});
		await PlayerMissionsInfo.create({ playerId: player.id });
		return player;
	}

	async function equip(playerId: number): Promise<void> {
		for (const itemCategory of [ItemCategory.WEAPON, ItemCategory.ARMOR, ItemCategory.POTION, ItemCategory.OBJECT]) {
			await InventorySlot.create({
				playerId,
				slot: 0,
				itemCategory,
				itemId: itemCategory === ItemCategory.WEAPON ? RARE_WEAPON_ID : 0,
				itemLevel: itemCategory === ItemCategory.WEAPON ? 2 : 0,
				itemEnchantmentId: null
			});
		}
	}

	it(`bills a single /respawn when ${N_CONCURRENT} run at once`, async () => {
		const dead = await createPlayer({
			money: START_MONEY, score: START_SCORE, level: 10, effectId: Effect.DEAD.id
		});
		await dead.update({ health: 0 });
		await equip(dead.id);
		const bill = repairBill.getWornEquipmentRepairBill(await inventorySlots.InventorySlots.getPlayerActiveObjects(dead.id));
		expect(bill).toBeGreaterThan(0);

		const responses = await runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const response: CrowniclesPacket[] = [];
			const fresh = await Player.findByPk(dead.id);
			if (!fresh) {
				throw new Error("The player vanished");
			}
			await respawn.respawnPlayer(fresh, response);
			return response;
		}));

		expect(packetsNamed(responses, "CommandRespawnPacketRes")).toHaveLength(1);
		expect(logs.filter(method => method === "logRespawn")).toHaveLength(1);
		expect(packetsNamed(responses, "CommandRespawnErrorAlreadyAlive")).toHaveLength(N_CONCURRENT - 1);
		const revived = await Player.findByPk(dead.id);
		expect(revived?.money).toBe(START_MONEY - bill);
		expect(revived?.debt).toBe(0);
		expect(revived?.score).toBe(START_SCORE - 1650);
		expect(revived?.effectId).not.toBe(Effect.DEAD.id);
		expect(revived?.getHealthValue()).toBe(Math.ceil((revived?.getMaxHealth() ?? 0) * 0.3));
	});

	it("gives back the whole health of a long rest, the affection resuming where the death stopped it", async () => {
		const now = Math.floor(Date.now() / 1000) * 1000;
		const timeDown = 20 * HOUR_MS;
		const dead = await createPlayer({
			money: START_MONEY, score: START_SCORE, level: 50, effectId: Effect.DEAD.id
		});
		await dead.update({
			health: 0,
			effectDuration: Effect.DEAD.timeMinutes,
			effectEndDate: new Date(now - timeDown + Effect.DEAD.timeMinutes * 60_000),
			affectionId: Effect.STARVING.id,
			affectionStartDate: new Date(now - timeDown - HOUR_MS / 60),
			affectionEndDate: new Date(now - timeDown + 10 * HOUR_MS)
		});
		await equip(dead.id);
		await dead.reload();

		await respawn.respawnPlayer(dead, []);
		const { settleFinishedAlterations } = loadProductionModule<PlayerAlterationsModule>("core/alterations/PlayerAlterations");
		const revived = await Player.findByPk(dead.id, { rejectOnEmpty: true });
		await settleFinishedAlterations(revived, []);

		expect(revived.getHealthValue()).toBe(revived.getMaxHealth());
		expect(revived.affectionId).toBe(Effect.STARVING.id);
		expect(Math.abs((revived.affectionEndDate?.valueOf() ?? 0) - (now + 10 * HOUR_MS))).toBeLessThan(10_000);
	});

	it("refuses a stale quote and only charges the refreshed amount after confirmation", async () => {
		const dead = await createPlayer({
			money: 0, score: START_SCORE, level: 10, debt: 200, effectId: Effect.DEAD.id
		});
		await dead.update({ health: 0 });
		await equip(dead.id);
		await dead.reload();
		const initial = await respawn.getRespawnPreview(dead, new Date());
		expect(initial.debtAdded).toBeGreaterThan(0);
		await playerLock.withLockedPlayerAndMissions(dead.id, async locked => {
			locked.money = 10;
			await locked.save();
		});

		const rejected: CrowniclesPacket[] = [];
		await respawn.respawnPlayer(dead, rejected, initial);
		expect(rejected).toMatchObject([{ quoteChanged: true }]);
		await dead.reload();
		expect(dead.isDead()).toBe(true);
		expect([dead.score, dead.money, dead.debt]).toEqual([START_SCORE, 10, 200]);
		expect(logs).not.toContain("logRespawn");

		const refreshed = await respawn.getRespawnPreview(dead, new Date());
		const accepted: CrowniclesPacket[] = [];
		await respawn.respawnPlayer(dead, accepted, refreshed);
		await dead.reload();
		expect(dead.isDead()).toBe(false);
		expect(dead.money).toBe(10 - refreshed.paidMoney);
		expect(dead.debt).toBe(refreshed.debt);
		expect(dead.score).toBe(START_SCORE - refreshed.lostScore);
		expect(packetsNamed([accepted], "CommandRespawnPacketRes")).toMatchObject([{
			debt: refreshed.debt, debtAdded: refreshed.debtAdded, paidMoney: refreshed.paidMoney
		}]);
	});

	it(`never makes the money nor the debt negative when ${N_CONCURRENT} repayments race`, async () => {
		const indebted = await createPlayer({
			money: 1000, debt: 600
		});
		const poor = await createPlayer({
			money: 300, debt: 1000
		});

		const repayAll = (playerId: number): Promise<CrowniclesPacket[][]> => runAllOrThrow(Array.from({ length: N_CONCURRENT }, async () => {
			const response: CrowniclesPacket[] = [];
			const fresh = await Player.findByPk(playerId);
			if (!fresh) {
				throw new Error("The player vanished");
			}
			await notary.handleNotaryRepayDebtReaction(fresh, { debt: fresh.debt, money: fresh.money }, response);
			return response;
		}));
		const [indebtedResponses, poorResponses] = await Promise.all([repayAll(indebted.id), repayAll(poor.id)]);

		const repaidOf = (responses: CrowniclesPacket[][]): number[] => packetsNamed(responses, "CommandReportNotaryDebtRepaidRes")
			.map(packet => (packet as CommandReportNotaryDebtRepaidRes).repaid)
			.filter(repaid => repaid > 0);
		expect(repaidOf(indebtedResponses)).toEqual([600]);
		expect(repaidOf(poorResponses)).toEqual([300]);
		expect(logs.filter(method => method === "logDebtRepayment")).toHaveLength(2);
		await indebted.reload();
		await poor.reload();
		expect([indebted.money, indebted.debt]).toEqual([400, 0]);
		expect([poor.money, poor.debt]).toEqual([0, 700]);
	});

	it("drops respawn packets and log when the outer transaction rolls back", async () => {
		const dead = await createPlayer({
			money: START_MONEY, score: START_SCORE, level: 10, effectId: Effect.DEAD.id
		});
		await dead.update({ health: 0 });
		await equip(dead.id);
		const response: CrowniclesPacket[] = [];
		await expect(playerLock.withLockedPlayerAndMissions(dead.id, async locked => {
			await respawn.respawnUnderLock(locked, response);
			expect(locked.isDead()).toBe(false);
			throw new Error("Rollback respawn");
		})).rejects.toThrow("Rollback respawn");

		await dead.reload();
		expect(dead.isDead()).toBe(true);
		expect(dead.money).toBe(START_MONEY);
		expect(dead.score).toBe(START_SCORE);
		expect(response).toEqual([]);
		expect(logs).not.toContain("logRespawn");
	});

	it("signals one committed gain at the repayment threshold, even when several arrive together", async () => {
		const debtor = await createPlayer({ money: 90, debt: 100 });
		const gain = async (response: CrowniclesPacket[], rollback = false): Promise<void> => {
			await playerLock.withLockedPlayerAndMissions(debtor.id, async locked => {
				await locked.addMoney({
					response, amount: 10, ignoreBlessing: true, reason: NumberChangeReason.BIG_EVENT
				});
				if (rollback) {
					throw new Error("Rollback gain");
				}
			});
		};
		const cancelled: CrowniclesPacket[] = [];
		await expect(gain(cancelled, true)).rejects.toThrow("Rollback gain");
		expect(packetsNamed([cancelled], "PlayerDebtRepayablePacket")).toHaveLength(0);

		const responses = Array.from({ length: N_CONCURRENT }, (): CrowniclesPacket[] => []);
		await runAllOrThrow(responses.map(response => gain(response)));
		await debtor.reload();
		expect(debtor.money).toBe(90 + 10 * N_CONCURRENT);
		expect(packetsNamed(responses, "PlayerDebtRepayablePacket")).toHaveLength(1);
	});

	it("drops repayment packets and log when the outer transaction rolls back", async () => {
		const debtor = await createPlayer({ money: 300, debt: 1000 });
		const response: CrowniclesPacket[] = [];
		await expect(playerLock.withLockedPlayerAndMissions(debtor.id, async locked => {
			await notary.repayDebtUnderLock(locked, 300, response);
			expect(locked.debt).toBe(700);
			throw new Error("Rollback repayment");
		})).rejects.toThrow("Rollback repayment");

		await debtor.reload();
		expect([debtor.money, debtor.debt]).toEqual([300, 1000]);
		expect(response).toEqual([]);
		expect(logs).not.toContain("logDebtRepayment");
	});

	it(`tells a rested dead player once when ${N_CONCURRENT} notification loops run at once`, async () => {
		const restedHours = 15;
		const dead = await createPlayer({ effectId: Effect.DEAD.id });
		await Player.update({
			effectDuration: Effect.DEAD.timeMinutes,
			effectEndDate: new Date(Date.now() - restedHours * 3_600_000 + Effect.DEAD.timeMinutes * 60_000),
			convalescenceNotified: false
		}, { where: { id: dead.id } });
		const sent = vi.spyOn(packetUtils.PacketUtils, "sendNotifications").mockImplementation(() => undefined);

		try {
			await runAllOrThrow(Array.from({ length: N_CONCURRENT }, () => recoveryNotifications.processDueRecoveryNotifications()));

			const told = sent.mock.calls.flatMap(call => call[0]).filter(packet => packet.keycloakId === dead.keycloakId);
			expect(told).toHaveLength(1);
			await dead.reload();
			expect(dead.convalescenceNotified).toBe(true);
		}
		finally {
			sent.mockRestore();
		}
	});
});
