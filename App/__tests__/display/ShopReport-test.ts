import {
	ShopOutcome, MARKET_TRENDS, PLANT_RECEPTION_FAILURES
} from "ws-packets/src/fromServer/shop/ShopRes";
import { MISSION_TYPES } from "ws-packets/src/objects/Mission";
import {
	isShopRefusal, marketReport, shopOutcomeReport
} from "@/src/display/ShopReport";

jest.mock("@/src/AppIcons", () => ({ AppIcons: { getIcon: (path: string): string => path } }));
jest.mock("@/src/translations/i18n", () => ({ i18n: {
	language: "fr",
	t: (key: string | string[], options?: Record<string, unknown>): string => {
		const resolved = Array.isArray(key) ? key[0] : key;
		return options && Object.keys(options).length > 0 ? `${resolved}(${JSON.stringify(options)})` : resolved;
	}
} }));

const NOW = 1_700_000_000_000;

describe("shop outcome report", () => {
	it("names the bought item and lists the materials it came with", () => {
		const report = shopOutcomeReport({
			kind: "purchase", shopItemId: "randomItem", amount: 2, materials: { iron: 3 }
		}, NOW);
		expect(report).toContain("commands:shop.genericPurchase");
		expect(report).toContain("commands:shop.shopItems.randomItem.name");
		expect(report).toContain("commands:shop.materialLine");
		expect(report).toContain("\"quantity\":3");
	});

	it("tells how many bought plants went straight to the home chest", () => {
		const linked = shopOutcomeReport({
			kind: "purchase", shopItemId: "weeklyPlantTier1", amount: 10, plantsSentToHomeStorage: 8
		}, NOW);
		const carried = shopOutcomeReport({
			kind: "purchase", shopItemId: "weeklyPlantTier1", amount: 1
		}, NOW);
		expect(linked).toContain("commands:shop.plantsSentToHomeStorage({\"count\":8})");
		expect(carried).not.toContain("plantsSentToHomeStorage");
	});

	it("says where to make room for plants that could not be received", () => {
		expect(shopOutcomeReport({
			kind: "noPlantSlot", reason: PLANT_RECEPTION_FAILURES.PLANT_SLOTS_FULL
		}, NOW)).toBe("commands:shop.noPlantSpace.plantSlotsFull");
		expect(shopOutcomeReport({ kind: "noPlantSlot" }, NOW)).toBe("commands:shop.noPlantSlotAvailable");
	});

	it("says how much currency is missing", () => {
		const report = shopOutcomeReport({
			kind: "notEnoughCurrency", missingCurrency: 40, currency: "money"
		}, NOW);
		expect(report).toContain("commands:shop.notEnoughMoney");
		expect(report).toContain("\"missingCurrency\":40");
	});

	it("tells nothing, rather than breaking the screen, about an answer only a newer server knows", () => {
		// Decoded from the wire like any packet, so outside the union this version of the app was built with
		expect(shopOutcomeReport(JSON.parse("{\"kind\":\"tradedIn\"}"), NOW)).toBe("");
	});

	it("tells the forecast of every horizon a trend is known for", () => {
		const report = marketReport({
			kind: "marketAnalysis",
			kingsMoneyTrends: [
				MARKET_TRENDS.RISE,
				MARKET_TRENDS.DROP,
				MARKET_TRENDS.STABLE
			],
			plantTrends: [
				{
					plantId: 1,
					trends: [
						MARKET_TRENDS.BIG_RISE,
						MARKET_TRENDS.NON_APPLICABLE,
						MARKET_TRENDS.DROP
					]
				},
				{
					plantId: 2,
					trends: [
						MARKET_TRENDS.NON_APPLICABLE,
						MARKET_TRENDS.NON_APPLICABLE,
						MARKET_TRENDS.NON_APPLICABLE
					]
				}
			]
		});
		expect(report.kingsMoney[0].text).toContain("marketAnalysis.kingsMoney.tomorrow.rise");
		expect(report.kingsMoney[1].text).toContain("marketAnalysis.kingsMoney.threeDays.drop");
		expect(report.plants).toHaveLength(1);
		expect(report.plants[0].lines).toEqual([
			{
				trend: MARKET_TRENDS.BIG_RISE, horizon: "", text: expect.stringContaining("marketAnalysis.plants.tomorrow.bigRise")
			}
		]);
		expect(report.outro).toContain("marketAnalysis.outro");
	});

	it("describes both the dropped mission and the one taking its place", () => {
		const mission = {
			missionId: "travel", missionObjective: 3, missionVariant: 0, numberDone: 0, missionType: MISSION_TYPES.NORMAL
		};
		const report = shopOutcomeReport({
			kind: "missionSkipped",
			oldMission: mission,
			newMission: {
				...mission, missionId: "fight"
			}
		}, NOW);
		expect(report).toContain("skipMission.successDescription");
		expect(report).toContain("skipMission.getNewMission");
	});

	it("keeps a refusal apart from a successful transaction", () => {
		const refusals: ShopOutcome[] = [
			{ kind: "noPlantSlot" },
			{ kind: "alreadyHasBadge" },
			{
				kind: "notEnoughCurrency", missingCurrency: 1, currency: "money"
			}
		];
		for (const refusal of refusals) {
			expect(isShopRefusal(refusal)).toBe(true);
		}
		expect(isShopRefusal({ kind: "slotBought" })).toBe(false);
		expect(isShopRefusal({
			kind: "badge", badgeId: "rich"
		})).toBe(false);
	});
});
