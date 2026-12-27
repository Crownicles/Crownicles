import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { buildHealthAlertData } from "../../../src/core/death/HealthAlert";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import InventorySlot from "../../../src/core/database/game/models/InventorySlot";
import { Homes } from "../../../src/core/database/game/models/Home";
import { Apartments } from "../../../src/core/database/game/models/Apartment";
import type { Apartment } from "../../../src/core/database/game/models/Apartment";
import {
	City, CityDataController
} from "../../../src/data/City";
import { PotionDataController } from "../../../src/data/Potion";
import { WeaponDataController } from "../../../src/data/Weapon";

import { HEALTH_ALERTS } from "../../../../Lib/src/constants/RespawnConstants";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { ItemNature } from "../../../../Lib/src/constants/ItemConstants";
import {
	asPlayer, makeHome
} from "../ModelStubs";

const NOW = new Date("2026-12-12T12:00:00Z");

const cityWithInn = CityDataController.instance.getAllValues().find(city => city.inns.some(inn => inn.rooms.length > 0));
const healingPotion = PotionDataController.instance.getAllValues().find(potion => potion.nature === ItemNature.HEALTH);
const attackPotion = PotionDataController.instance.getAllValues().find(potion => potion.nature === ItemNature.ATTACK);
const weapon = WeaponDataController.instance.getById(1);

function hurtPlayer(health: number, lastBedUsedAt: Date | null = null, destinationId: number | null = cityWithInn?.maps[0] ?? null, wallet: {
	debt?: number; money?: number;
} = {}): ReturnType<typeof asPlayer> {
	return asPlayer({
		id: 2,
		lastBedUsedAt,
		money: wallet.money ?? 100_000,
		isMoneyFrozen: () => (wallet.debt ?? 0) > 0,
		getHealth: () => health,
		getMaxHealth: () => 100,
		getHealthLossCapRatio: () => 0.6,
		getDestinationId: () => destinationId
	});
}

function carrying(items: unknown[]): void {
	vi.spyOn(InventorySlots, "getOfPlayer").mockResolvedValue(items.map(item => Object.assign(Object.create(InventorySlot.prototype) as InventorySlot, {
		getItem: () => item
	})));
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("buildHealthAlertData", () => {
	it("stays silent while a single loss cannot kill the player", async () => {
		expect(await buildHealthAlertData(hurtPlayer(61), NOW)).toBeUndefined();
	});

	it("hints that a single loss can kill, with the same heals in reach", async () => {
		carrying([healingPotion]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue(null);

		expect(await buildHealthAlertData(hurtPlayer(60), NOW)).toEqual({
			alert: HEALTH_ALERTS.ONE_HIT,
			heals: {
				potion: true, inn: true, homeBed: false
			}
		});
	});

	it("lists the potion carried, the inn and the home bed of the city the player is heading to under the low health share", async () => {
		carrying([healingPotion]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(makeHome({ cityId: cityWithInn?.id }));
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue(null);

		expect(await buildHealthAlertData(hurtPlayer(29), NOW)).toEqual({
			alert: HEALTH_ALERTS.LOW_HEALTH,
			heals: {
				potion: true, inn: true, homeBed: true
			}
		});
	});

	it("counts the bed of an apartment in that city, and no bed while the bed cooldown runs", async () => {
		carrying([]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue({ id: 1 } as Apartment);

		expect((await buildHealthAlertData(hurtPlayer(10), NOW))?.heals).toEqual({
			potion: false, inn: true, homeBed: true
		});
		expect((await buildHealthAlertData(hurtPlayer(10, new Date(NOW.getTime() - HomeConstants.BED_COOLDOWN_MS + 1)), NOW))?.heals).toEqual({
			potion: false, inn: false, homeBed: false
		});
	});

	it("counts only a healing potion, and no bed without a home nor an apartment in that city", async () => {
		carrying([attackPotion, weapon]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(makeHome({ cityId: "somewhere_else" }));
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue(null);

		expect((await buildHealthAlertData(hurtPlayer(10), NOW))?.heals).toEqual({
			potion: false, inn: true, homeBed: false
		});
	});

	it("counts no inn without a room, nor any bed away from a city", async () => {
		carrying([]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue({ id: 1 } as Apartment);
		vi.spyOn(CityDataController.instance, "getCityByMapId").mockReturnValueOnce(Object.assign(Object.create(City.prototype) as City, {
			id: "ruins", inns: [{ rooms: [] }]
		}));

		expect((await buildHealthAlertData(hurtPlayer(10), NOW))?.heals).toEqual({
			potion: false, inn: false, homeBed: true
		});
		expect((await buildHealthAlertData(hurtPlayer(10, null, null), NOW))?.heals).toEqual({
			potion: false, inn: false, homeBed: false
		});
	});

	it("counts the inn from the price of its cheapest room", async () => {
		carrying([]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(null);
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue(null);
		const cheapest = Math.min(...(cityWithInn?.inns ?? []).flatMap(inn => inn.rooms.map(room => room.price)));
		const innAt = async (money: number): Promise<boolean | undefined> =>
			(await buildHealthAlertData(hurtPlayer(10, null, cityWithInn?.maps[0] ?? null, { money }), NOW))?.heals?.inn;

		expect(await innAt(cheapest)).toBe(true);
		expect(await innAt(cheapest - 1)).toBe(false);
	});

	it("counts no inn room for a player whose money is frozen by a debt, the potion and the bed staying free", async () => {
		carrying([healingPotion]);
		vi.spyOn(Homes, "getOfPlayer").mockResolvedValue(makeHome({ cityId: cityWithInn?.id }));
		vi.spyOn(Apartments, "getOfPlayerInCity").mockResolvedValue(null);

		expect((await buildHealthAlertData(hurtPlayer(10, null, cityWithInn?.maps[0] ?? null, { debt: 4000 }), NOW))?.heals).toEqual({
			potion: true, inn: false, homeBed: true
		});
	});
});
