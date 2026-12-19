import {
	afterAll, beforeAll, describe, expect, it, vi
} from "vitest";
import {
	IntegrationTestEnvironment, setupIntegrationDb
} from "../_setup";
import {
	initModel as initLogsPlayers, LogsPlayers
} from "../../src/core/database/logs/models/LogsPlayers";
import {
	initModel as initClassicalShopBuyouts, LogsClassicalShopBuyouts
} from "../../src/core/database/logs/models/LogsClassicalShopBuyouts";
import { LogsReadRequests } from "../../src/core/database/logs/LogsReadRequests";
import { getRemainingApothecaryRemedies } from "../../src/core/utils/ApothecaryShopItems";
import { ShopItemType } from "../../../Lib/src/constants/LogsConstants";
import { getDateLogs } from "../../../Lib/src/utils/TimeUtils";

vi.mock("../../src/app", () => ({ crowniclesInstance: {} }));
vi.mock("../../src/bootstrap", () => ({ botConfig: {} }));

const EIGHT_DAYS_IN_SECONDS = 8 * 24 * 60 * 60;

// A newcomer buys two remedies per week
const NEWCOMER_LEVEL = 30;

let env: IntegrationTestEnvironment;

beforeAll(async () => {
	env = await setupIntegrationDb("apothecary_weekly_limit");
	initLogsPlayers(env.sequelize);
	initClassicalShopBuyouts(env.sequelize);
	await env.sequelize.sync();
}, 60_000);

afterAll(async () => {
	if (env) {
		await env.teardown();
	}
}, 60_000);

async function logBuyout(playerId: number, shopItem: ShopItemType, date: number): Promise<void> {
	await LogsClassicalShopBuyouts.create({
		playerId, shopItem, amount: 1, cityId: null, date
	});
}

describe("Weekly limit of the apothecary", () => {
	it("counts only the remedies bought this week, not the older ones nor the other shop items", async () => {
		const player = await LogsPlayers.create({ keycloakId: "remedyBuyer" });
		const now = getDateLogs();
		await logBuyout(player.id, ShopItemType.REMEDY_HERBAL_TEA, now);
		await logBuyout(player.id, ShopItemType.REMEDY_HERBAL_TEA, now - EIGHT_DAYS_IN_SECONDS);
		await logBuyout(player.id, ShopItemType.TOKEN_CHARITY, now);
		await logBuyout(player.id, ShopItemType.DAILY_POTION, now);

		expect(await getRemainingApothecaryRemedies("remedyBuyer", NEWCOMER_LEVEL)).toBe(1);
		expect(await LogsReadRequests.getTokenCharityCountReceivedByPlayerThisWeek("remedyBuyer")).toBe(1);

		await logBuyout(player.id, ShopItemType.REMEDY_CRYSTAL_OINTMENT, now);

		expect(await getRemainingApothecaryRemedies("remedyBuyer", NEWCOMER_LEVEL)).toBe(0);
	});
});
