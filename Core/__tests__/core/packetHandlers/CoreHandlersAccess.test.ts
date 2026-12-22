import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import {
	APP_CONTEXT, APP_KEYCLOAK_ID, dispatch
} from "./PacketDispatchFixture";
import "../../../src/core/packetHandlers/handlers/CoreHandlers";
import {
	CommandReportCookingCraftReq, CommandReportCookingMenuReq, CommandReportCookingUnavailableRes, CommandReportCookingUnpinReq,
	CommandReportFoodShopBuyErrorRes, CommandReportFoodShopBuyReq, CommandReportGuildDomainDepositTreasuryErrorRes,
	CommandReportGuildDomainDepositTreasuryReq, CommandReportGuildDomainUpgradeErrorRes, CommandReportGuildDomainUpgradeReq,
	CommandReportHomeChestActionReq, CommandReportHomeChestActionRes, CommandReportHomeChestInfoReq, CommandReportPlantTransferReq
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	isAtGuildDomain, isAtLodging, isInOpenCity
} from "../../../src/core/report/CityPresence";
import {
	isFurnaceLit, keepFurnaceLit
} from "../../../src/core/cooking/LitFurnaces";
import {
	handleCookingCraft, handleCookingMenu, handleCookingUnpin
} from "../../../src/core/report/ReportCookingService";
import { handleChestAction } from "../../../src/core/report/ReportCityService";
import { handleHomeChestInfo } from "../../../src/core/report/ReportCityChestService";
import { handlePlantTransfer } from "../../../src/core/report/ReportGardenService";
import { handleGuildDomainUpgrade } from "../../../src/core/report/ReportCityGuildDomainService";
import { handleFoodShopBuy } from "../../../src/core/report/ReportCityFoodShopService";
import { handleGuildDomainDepositTreasury } from "../../../src/core/report/ReportCityGuildDomainShopService";

vi.mock("../../../src/core/report/CityPresence", () => ({
	isAtGuildDomain: vi.fn(), isAtLodging: vi.fn(), isInOpenCity: vi.fn()
}));
vi.mock("../../../src/core/cooking/LitFurnaces", () => ({
	isFurnaceLit: vi.fn(), keepFurnaceLit: vi.fn()
}));
vi.mock("../../../src/core/report/ReportCookingService", () => ({
	handleCookingIgnite: vi.fn(), handleCookingWoodConfirm: vi.fn(), handleCookingRevive: vi.fn(), handleCookingCraft: vi.fn(),
	handleCookingMenu: vi.fn(), handleCookingPin: vi.fn(), handleCookingUnpin: vi.fn(), handleCookingSetSpecialty: vi.fn(), handleCookingRemoveSpecialty: vi.fn()
}));
vi.mock("../../../src/core/report/ReportCityService", () => ({ handleChestAction: vi.fn() }));
vi.mock("../../../src/core/report/ReportCityChestService", () => ({
	handleHomeChestInfo: vi.fn(), INVALID_CHEST_ACTION: { success: false, error: "invalid" }
}));
vi.mock("../../../src/core/report/ReportGardenService", () => ({
	handleGardenHarvest: vi.fn(), handleGardenPlant: vi.fn(), handleGardenWater: vi.fn(), handlePlantTransfer: vi.fn(),
	makeTransferErrorPacket: (error: string): object => ({ error })
}));
vi.mock("../../../src/core/report/ReportCityGuildDomainService", () => ({ handleGuildDomainUpgrade: vi.fn() }));
vi.mock("../../../src/core/report/ReportCityFoodShopService", () => ({ handleFoodShopBuy: vi.fn() }));
vi.mock("../../../src/core/report/ReportCityGuildDomainShopService", () => ({ handleGuildDomainDepositTreasury: vi.fn() }));
vi.mock("../../../src/core/report/ReportGuildFoodReimbursement", () => ({ offerGuildFoodReimbursement: vi.fn() }));
vi.mock("../../../src/core/report/ReportGuildDomainData", () => ({ buildGuildDomainSnapshot: vi.fn() }));

const CRAFT = {
	slotIndex: 0, recipeId: "stew"
};

describe("actions of a city menu sent from anywhere", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(isAtLodging).mockResolvedValue(false);
		vi.mocked(isAtGuildDomain).mockResolvedValue(false);
		vi.mocked(isInOpenCity).mockResolvedValue(false);
		vi.mocked(isFurnaceLit).mockReturnValue(false);
	});

	it("keeps the chest and the plants of a home closed from afar", async () => {
		for (const request of [CommandReportHomeChestInfoReq, CommandReportHomeChestActionReq]) {
			const [answer] = await dispatch(request);
			expect(answer).toBeInstanceOf(CommandReportHomeChestActionRes);
			expect(answer).toMatchObject({ success: false });
		}
		expect(await dispatch(CommandReportPlantTransferReq)).toEqual([{ error: "invalid" }]);
		expect(handleHomeChestInfo).not.toHaveBeenCalled();
		expect(handleChestAction).not.toHaveBeenCalled();
		expect(handlePlantTransfer).not.toHaveBeenCalled();
	});

	it("lets the player use them once there", async () => {
		vi.mocked(isAtLodging).mockResolvedValue(true);
		await dispatch(CommandReportHomeChestInfoReq);
		await dispatch(CommandReportHomeChestActionReq);
		await dispatch(CommandReportPlantTransferReq);
		expect(handleHomeChestInfo).toHaveBeenCalledTimes(1);
		expect(handleChestAction).toHaveBeenCalledTimes(1);
		expect(handlePlantTransfer).toHaveBeenCalledTimes(1);
	});

	it("cooks nothing away from home, nor on a furnace nobody lit", async () => {
		expect(await dispatch(CommandReportCookingMenuReq)).toEqual([expect.any(CommandReportCookingUnavailableRes)]);
		vi.mocked(isAtLodging).mockResolvedValue(true);
		expect(await dispatch(CommandReportCookingCraftReq, CRAFT)).toEqual([expect.any(CommandReportCookingUnavailableRes)]);
		expect(handleCookingMenu).not.toHaveBeenCalled();
		expect(handleCookingCraft).not.toHaveBeenCalled();
	});

	it("cooks at home on a burning furnace, which keeps burning", async () => {
		vi.mocked(isAtLodging).mockResolvedValue(true);
		vi.mocked(isFurnaceLit).mockReturnValue(true);
		vi.mocked(handleCookingCraft).mockResolvedValue([]);
		await dispatch(CommandReportCookingCraftReq, CRAFT);
		expect(handleCookingCraft).toHaveBeenCalledWith(APP_KEYCLOAK_ID, expect.objectContaining(CRAFT), APP_CONTEXT);
		expect(keepFurnaceLit).toHaveBeenCalledWith(APP_KEYCLOAK_ID);
	});

	it("does not take the front end's word for a burning furnace", async () => {
		vi.mocked(isAtLodging).mockResolvedValue(true);
		vi.mocked(handleCookingUnpin).mockResolvedValue([]);
		for (const lit of [false, true]) {
			vi.mocked(isFurnaceLit).mockReturnValue(lit);
			await dispatch(CommandReportCookingUnpinReq, { fromIgnitedView: true });
			expect(handleCookingUnpin).toHaveBeenLastCalledWith(APP_KEYCLOAK_ID, expect.objectContaining({ fromIgnitedView: lit }));
		}
	});

	it("manages the guild domain from its city only", async () => {
		expect(await dispatch(CommandReportGuildDomainUpgradeReq)).toEqual([expect.any(CommandReportGuildDomainUpgradeErrorRes)]);
		expect(await dispatch(CommandReportGuildDomainDepositTreasuryReq)).toEqual([expect.any(CommandReportGuildDomainDepositTreasuryErrorRes)]);
		expect(await dispatch(CommandReportFoodShopBuyReq)).toEqual([expect.any(CommandReportFoodShopBuyErrorRes)]);
		expect(handleGuildDomainUpgrade).not.toHaveBeenCalled();
		expect(handleGuildDomainDepositTreasury).not.toHaveBeenCalled();
		expect(handleFoodShopBuy).not.toHaveBeenCalled();

		vi.mocked(isAtGuildDomain).mockResolvedValue(true);
		vi.mocked(isInOpenCity).mockResolvedValue(true);
		await dispatch(CommandReportGuildDomainUpgradeReq);
		await dispatch(CommandReportGuildDomainDepositTreasuryReq);
		await dispatch(CommandReportFoodShopBuyReq);
		expect(handleGuildDomainUpgrade).toHaveBeenCalledTimes(1);
		expect(handleGuildDomainDepositTreasury).toHaveBeenCalledTimes(1);
		expect(handleFoodShopBuy).toHaveBeenCalledTimes(1);
	});

	it("pays the guild back for its food in whichever city it was bought", async () => {
		vi.mocked(isInOpenCity).mockResolvedValue(true);
		await dispatch(CommandReportGuildDomainDepositTreasuryReq, { isReimburse: true });
		expect(handleGuildDomainDepositTreasury).toHaveBeenCalledTimes(1);
	});
});
