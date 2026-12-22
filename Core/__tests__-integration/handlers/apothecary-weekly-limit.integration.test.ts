import {
	afterAll, beforeAll, beforeEach, describe, expect, it
} from "vitest";
import {
	IntegrationTestEnvironment, setupIntegrationDb
} from "../_setup";
import {
	CoreTestEnvironment, createNoopLogsDatabase, loadProductionModule, pinInertDailyMission, runAllOrThrow, setupCoreForTests
} from "../_coreSetup";
import type { Player } from "../../src/core/database/game/models/Player";
import type { City } from "../../src/data/City";
import type {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import type {
	ReactionCollectorCreationPacket, ReactionCollectorReactPacket
} from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import type { ReactionCollectorShopItemReaction } from "../../../Lib/src/packets/interaction/ReactionCollectorShop";
import { ShopItemType } from "../../../Lib/src/constants/LogsConstants";
import { ItemCategory } from "../../../Lib/src/constants/ItemConstants";
import { Effect } from "../../../Lib/src/types/Effect";
import { getDateLogs } from "../../../Lib/src/utils/TimeUtils";
import { getApothecaryRemedyPrice } from "../../../Lib/src/utils/ApothecaryUtils";

type LogPlayersModule = typeof import("../../src/core/database/logs/models/LogsPlayers");
type LogBuyoutsModule = typeof import("../../src/core/database/logs/models/LogsClassicalShopBuyouts");
type LogReadsModule = typeof import("../../src/core/database/logs/LogsReadRequests");
type ApothecaryModule = typeof import("../../src/core/utils/ApothecaryShopItems");
type ShopModule = typeof import("../../src/core/report/ReportCityShopService");
type CollectorModule = typeof import("../../src/core/utils/ReactionsCollector");
type PlayerModule = typeof import("../../src/core/database/game/models/Player");

const EIGHT_DAYS_IN_SECONDS = 8 * 24 * 60 * 60;
const NEWCOMER_LEVEL = 30;
const TEA_PRICE = getApothecaryRemedyPrice(NEWCOMER_LEVEL, 1);
const TEA_ID = 98;
const CITY = { id: "boug_coton" } as City;

let env: CoreTestEnvironment;
let logs: IntegrationTestEnvironment;
let players: PlayerModule;
let logPlayers: LogPlayersModule;
let logBuyouts: LogBuyoutsModule;
let apothecary: ApothecaryModule;
let shops: ShopModule;
let collectors: CollectorModule;
const saleLogs: string[] = [];

beforeAll(async () => {
	env = await setupCoreForTests("apothecary");
	await pinInertDailyMission(env);
	logs = await setupIntegrationDb("apothecary_logs");
	players = loadProductionModule<PlayerModule>("core/database/game/models/Player");
	logPlayers = loadProductionModule<LogPlayersModule>("core/database/logs/models/LogsPlayers");
	logBuyouts = loadProductionModule<LogBuyoutsModule>("core/database/logs/models/LogsClassicalShopBuyouts");
	apothecary = loadProductionModule<ApothecaryModule>("core/utils/ApothecaryShopItems");
	shops = loadProductionModule<ShopModule>("core/report/ReportCityShopService");
	collectors = loadProductionModule<CollectorModule>("core/utils/ReactionsCollector");
	logPlayers.initModel(logs.sequelize);
	logBuyouts.initModel(logs.sequelize);
	await logs.sequelize.sync();
	env.crownicles.setLogsDatabaseForTests(createNoopLogsDatabase(method => {
		if (["logClassicalShopBuyout", "logMoneyChange", "logItemGain"].includes(method)) {
			saleLogs.push(method);
		}
	}));
}, 60_000);

beforeEach(() => {
	saleLogs.length = 0;
});

afterAll(async () => {
	await logs?.teardown();
	await env?.teardown();
}, 60_000);

async function createBuyer(keycloakId: string, money: number): Promise<Player> {
	const player = await players.Player.create({
		keycloakId, money, level: NEWCOMER_LEVEL, insideCity: true, mapLinkId: 4, effectId: Effect.NO_EFFECT.id
	});
	const { models } = env.crownicles.gameDatabase.sequelize;
	await models.InventoryInfo.create({ playerId: player.id });
	await models.PlayerMissionsInfo.create({ playerId: player.id });
	return player;
}

async function logBuyout(playerId: number, shopItem: ShopItemType, date: number): Promise<void> {
	await logBuyouts.LogsClassicalShopBuyouts.create({
		playerId, shopItem, amount: 1, cityId: null, date
	});
}

async function selectTea(player: Player): Promise<ReactionCollectorReactPacket> {
	const response: CrowniclesPacket[] = [];
	await shops.openApothecary({
		player, city: CITY, response, context: { keycloakId: player.keycloakId } as PacketContext, onClose: () => Promise.resolve()
	});
	const shop = response[0] as ReactionCollectorCreationPacket;
	const reactionIndex = shop.reactions.findIndex(reaction => (reaction.data as ReactionCollectorShopItemReaction).shopItemId === ShopItemType.REMEDY_HERBAL_TEA);
	return { id: shop.id, keycloakId: player.keycloakId, reactionIndex } as ReactionCollectorReactPacket;
}

function countTea(player: Player): Promise<number> {
	return env.crownicles.gameDatabase.sequelize.models.InventorySlot.count({
		where: { playerId: player.id, itemCategory: ItemCategory.POTION, itemId: TEA_ID }
	});
}

describe("Weekly limit of the apothecary", () => {
	it("counts only the remedies bought this week, not the older ones nor the other shop items", async () => {
		const { LogsReadRequests } = loadProductionModule<LogReadsModule>("core/database/logs/LogsReadRequests");
		const buyer = await createBuyer("remedyBuyer", TEA_PRICE);
		const player = await logPlayers.LogsPlayers.create({ keycloakId: buyer.keycloakId });
		const now = getDateLogs();
		await logBuyout(player.id, ShopItemType.REMEDY_HERBAL_TEA, now);
		await logBuyout(player.id, ShopItemType.REMEDY_HERBAL_TEA, now - EIGHT_DAYS_IN_SECONDS);
		await logBuyout(player.id, ShopItemType.TOKEN_CHARITY, now);
		await logBuyout(player.id, ShopItemType.DAILY_POTION, now);

		expect(await apothecary.getRemainingApothecaryRemedies(buyer)).toBe(1);
		expect(await LogsReadRequests.getTokenCharityCountReceivedByPlayerThisWeek("remedyBuyer")).toBe(1);

		await logBuyout(player.id, ShopItemType.REMEDY_CRYSTAL_OINTMENT, now);

		expect(await apothecary.getRemainingApothecaryRemedies(buyer)).toBe(0);
	});

	it.each([
		{ resource: "quota", legacy: true, money: TEA_PRICE * 2, refusal: "CommandShopBoughtTooMuchRemedies" },
		{ resource: "balance", legacy: false, money: TEA_PRICE * 2 - 1, refusal: "CommandShopNotEnoughCurrency" }
	])("sells exactly one dose to two concurrent confirmations with one remaining $resource", async ({ resource, legacy, money, refusal }) => {
		const buyer = await createBuyer(resource, money);
		if (legacy) {
			const logPlayer = await logPlayers.LogsPlayers.create({ keycloakId: buyer.keycloakId });
			await logBuyout(logPlayer.id, ShopItemType.REMEDY_STEW, getDateLogs());
		}
		const attempts = [await selectTea(buyer), await selectTea(buyer)];
		const responses = await runAllOrThrow(attempts.map(async attempt => {
			const response: CrowniclesPacket[] = [];
			await collectors.ReactionCollectorController.reactPacket(response, attempt);
			return response;
		}));
		const packets = responses.flat().map(packet => packet.constructor.name);
		expect(packets.filter(name => name === "CommandShopGenericPurchase")).toHaveLength(1);
		expect(packets).toContain(refusal);
		expect((await buyer.reload()).money).toBe(money - TEA_PRICE);
		expect(await countTea(buyer)).toBe(1);
		expect(await apothecary.getRemainingApothecaryRemedies(buyer)).toBe(legacy ? 0 : 1);
		expect(saleLogs.sort()).toEqual(["logClassicalShopBuyout", "logItemGain", "logMoneyChange"]);
	});

	it("drops the payment, dose, quota, logs and success packet when the game transaction rolls back", async () => {
		const buyer = await createBuyer("rollback", TEA_PRICE);
		const attempt = await selectTea(buyer);
		const response: CrowniclesPacket[] = [];
		await expect(env.crownicles.gameDatabase.sequelize.transaction(async () => {
			await collectors.ReactionCollectorController.reactPacket(response, attempt);
			expect(await countTea(buyer)).toBe(1);
			expect((await buyer.reload()).money).toBe(0);
			expect(await apothecary.getRemainingApothecaryRemedies(buyer)).toBe(1);
			throw new Error("Aborted purchase");
		})).rejects.toThrow("Aborted purchase");
		expect((await buyer.reload()).money).toBe(TEA_PRICE);
		expect(await countTea(buyer)).toBe(0);
		expect(await apothecary.getRemainingApothecaryRemedies(buyer)).toBe(2);
		expect(response.map(packet => packet.constructor.name)).toEqual(["ReactionCollectorStopPacket"]);
		expect(saleLogs).toEqual([]);
	});

	it("uses money earned after opening and does not charge for a dose a full inventory cannot take", async () => {
		const buyer = await createBuyer("stale", 0);
		const first = await selectTea(buyer);
		await players.Player.update({ money: TEA_PRICE * 2 }, { where: { id: buyer.id } });
		await collectors.ReactionCollectorController.reactPacket([], first);
		expect((await buyer.reload()).money).toBe(TEA_PRICE);
		expect(await countTea(buyer)).toBe(1);
		await env.crownicles.gameDatabase.sequelize.models.InventorySlot.update({ itemId: TEA_ID }, {
			where: { playerId: buyer.id, itemCategory: ItemCategory.POTION, slot: 0 }
		});
		const response: CrowniclesPacket[] = [];
		await collectors.ReactionCollectorController.reactPacket(response, await selectTea(buyer));
		expect(response.map(packet => packet.constructor.name)).toEqual(["ReactionCollectorStopPacket", "CommandReportCityInventoryFullRes"]);
		expect((await buyer.reload()).money).toBe(TEA_PRICE);
		expect(await countTea(buyer)).toBe(2);
		expect(await apothecary.getRemainingApothecaryRemedies(buyer)).toBe(1);
	});
});
