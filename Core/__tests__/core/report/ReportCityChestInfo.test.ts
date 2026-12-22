import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import { handleHomeChestInfo } from "../../../src/core/report/ReportCityChestService";
import { Players } from "../../../src/core/database/game/models/Player";
import {
	Home, Homes
} from "../../../src/core/database/game/models/Home";
import {
	InventorySlot, InventorySlots
} from "../../../src/core/database/game/models/InventorySlot";
import {
	HomeChestSlot, HomeChestSlots
} from "../../../src/core/database/game/models/HomeChestSlot";
import { HomePlantStorages } from "../../../src/core/database/game/models/HomePlantStorage";
import { PlayerPlantSlots } from "../../../src/core/database/game/models/PlayerPlantSlot";
import InventoryInfo from "../../../src/core/database/game/models/InventoryInfo";
import { CommandReportHomeChestActionRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { ItemCategory } from "../../../../Lib/src/constants/ItemConstants";
import { HomeLevel } from "../../../../Lib/src/types/HomeLevel";
import {
	makeCityPlayer, makeInventorySlot
} from "./CityPlayerFixture";
import { makeHome } from "../ModelStubs";

const HOME_LEVEL = 4;
const CARRIED_WEAPON_ID = 11;
const STORED_ARMOR_ID = 2;

async function readChest(): Promise<CrowniclesPacket[]> {
	const response: CrowniclesPacket[] = [];
	await handleHomeChestInfo("city-player", response);
	return response;
}

describe("reading the chest without moving anything", () => {
	let home: Home | null;
	let inventory: InventorySlot[];

	beforeEach(() => {
		home = makeHome({ level: HOME_LEVEL });
		inventory = [
			makeInventorySlot({
				slot: 0, itemCategory: ItemCategory.WEAPON, itemId: CARRIED_WEAPON_ID
			})
		];
		vi.spyOn(Players, "getByKeycloakId").mockResolvedValue(makeCityPlayer(0));
		vi.spyOn(Homes, "getOfPlayer").mockImplementation(() => Promise.resolve(home));
		vi.spyOn(InventorySlots, "getOfPlayer").mockImplementation(() => Promise.resolve(inventory));
		vi.spyOn(InventoryInfo, "findOne").mockResolvedValue(null);
		vi.spyOn(HomePlantStorages, "getOfHome").mockResolvedValue([]);
		vi.spyOn(PlayerPlantSlots, "ensureSlotsForCount").mockResolvedValue(undefined);
		vi.spyOn(PlayerPlantSlots, "getPlantSlots").mockResolvedValue([]);
		vi.spyOn(HomeChestSlots, "ensureSlotsForLevel").mockResolvedValue(undefined);
		vi.spyOn(HomeChestSlots, "getOfHome").mockResolvedValue([
			Object.assign(Object.create(HomeChestSlot.prototype) as HomeChestSlot, {
				homeId: 3, slot: 1, itemCategory: ItemCategory.ARMOR, itemId: STORED_ARMOR_ID, itemLevel: 0, itemEnchantmentId: null
			})
		]);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("lists what is stored, what can be stored, and the room of the home", async () => {
		const [chest, ...others] = await readChest();

		expect(others).toEqual([]);
		expect(chest).toBeInstanceOf(CommandReportHomeChestActionRes);
		expect(chest).toMatchObject({
			success: true,
			chestItems: [
				{
					slot: 1, category: ItemCategory.ARMOR
				}
			],
			depositableItems: [
				{
					slot: 0, category: ItemCategory.WEAPON
				}
			],
			slotsPerCategory: HomeLevel.LEVEL_4.features.chestSlots
		});
	});

	it.each([
		["a player without a home", (): void => {
			home = null;
		}],
		["a home of an unknown level", (): void => {
			home = makeHome({ level: 99 });
		}],
		["an unknown player", (): void => {
			vi.mocked(Players.getByKeycloakId).mockResolvedValue(null);
		}]
	])("answers an empty chest and an error to %s", async (_who, prepare) => {
		prepare();

		expect(await readChest()).toMatchObject([
			{
				success: false, error: HomeConstants.CHEST_ERRORS.INVALID, chestItems: [], depositableItems: []
			}
		]);
	});
});
