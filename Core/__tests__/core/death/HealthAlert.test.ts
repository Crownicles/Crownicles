import {
	afterEach, describe, expect, it, vi
} from "vitest";
import { buildHealthAlertData } from "../../../src/core/death/HealthAlert";
import { InventorySlots } from "../../../src/core/database/game/models/InventorySlot";
import InventorySlot from "../../../src/core/database/game/models/InventorySlot";
import { Homes } from "../../../src/core/database/game/models/Home";
import { Apartments } from "../../../src/core/database/game/models/Apartment";
import type { Apartment } from "../../../src/core/database/game/models/Apartment";
import { CityDataController } from "../../../src/data/City";
import { PotionDataController } from "../../../src/data/Potion";
import { HEALTH_ALERTS } from "../../../../Lib/src/constants/RespawnConstants";
import { HomeConstants } from "../../../../Lib/src/constants/HomeConstants";
import { ItemNature } from "../../../../Lib/src/constants/ItemConstants";
import {
	asPlayer, makeHome
} from "../ModelStubs";

const NOW = new Date("2026-12-12T12:00:00Z");

const cityWithInn = CityDataController.instance.getAllValues().find(city => city.inns.some(inn => inn.rooms.length > 0));
const healingPotion = PotionDataController.instance.getAllValues().find(potion => potion.nature === ItemNature.HEALTH);

function hurtPlayer(health: number, lastBedUsedAt: Date | null = null): ReturnType<typeof asPlayer> {
	return asPlayer({
		id: 2,
		lastBedUsedAt,
		getHealth: () => health,
		getMaxHealth: () => 100,
		getHealthLossCapRatio: () => 0.6,
		getDestinationId: () => cityWithInn?.maps[0] ?? null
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

	it("hints that a single loss can kill, without listing heals", async () => {
		expect(await buildHealthAlertData(hurtPlayer(60), NOW)).toEqual({ alert: HEALTH_ALERTS.ONE_HIT });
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
});
