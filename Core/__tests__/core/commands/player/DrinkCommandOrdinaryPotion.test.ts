import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../../../src/core/utils/withLockedPlayerAndMissions", () => ({
	withLockedPlayerAndMissions: vi.fn()
}));

import {
	APP_KEYCLOAK_ID, dispatch
} from "../../packetHandlers/PacketDispatchFixture";
import {
	setupPlayerRowHarness, useLogsDatabase
} from "../../database/models/PlayerRowFixture";
import { serveCommandsFromRow } from "../../database/models/CommandPlayerRowFixture";
import { makeInventorySlot } from "../../report/CityPlayerFixture";
import "../../../../src/commands/player/DrinkCommand";
import { PlayerCookingRecipe } from "../../../../src/core/database/game/models/PlayerCookingRecipe";
import {
	InventorySlot, InventorySlots
} from "../../../../src/core/database/game/models/InventorySlot";
import { ReactionCollectorController } from "../../../../src/core/utils/ReactionsCollector";
import { BlockingUtils } from "../../../../src/core/utils/BlockingUtils";
import { PotionDataController } from "../../../../src/data/Potion";
import {
	CommandDrinkCancelDrink, CommandDrinkPacketReq, CommandDrinkPacketRes
} from "../../../../../Lib/src/packets/commands/CommandDrinkPacket";
import {
	CrowniclesPacket, makePacket
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorCreationPacket, ReactionCollectorReactPacket
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorStopPacket } from "../../../../../Lib/src/packets/interaction/ReactionCollectorStopPacket";
import { ReactionCollectorDrinkReaction } from "../../../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import {
	ItemCategory, ItemNature
} from "../../../../../Lib/src/constants/ItemConstants";

const ENERGY_POTION = PotionDataController.instance.getById(59)!;
const TIME_POTION_ID = 10;
const RESERVE_SLOT = 1;
const ENERGY_LOST = ENERGY_POTION.power + 5;

describe("DrinkCommand, once an ordinary potion is chosen", () => {
	const harness = setupPlayerRowHarness();
	let inventory: InventorySlot[];

	function carry(slot: number, itemCategory: ItemCategory, itemId: number): void {
		inventory.push(makeInventorySlot({
			slot, itemCategory, itemId
		}));
	}

	function reservePotion(): InventorySlot | undefined {
		return inventory.find(slot => slot.itemCategory === ItemCategory.POTION && slot.slot === RESERVE_SLOT);
	}

	async function openMenu(): Promise<ReactionCollectorCreationPacket> {
		const [menu] = await dispatch(CommandDrinkPacketReq);
		if (!(menu instanceof ReactionCollectorCreationPacket)) {
			throw new Error("The potions were not offered");
		}
		return menu;
	}

	/** Answer the menu with a potion; what the menu itself sends when it closes is left out. */
	async function choose(menu: ReactionCollectorCreationPacket, potionId: number): Promise<CrowniclesPacket[]> {
		const response: CrowniclesPacket[] = [];
		await ReactionCollectorController.reactPacket(response, makePacket(ReactionCollectorReactPacket, {
			id: menu.id,
			keycloakId: APP_KEYCLOAK_ID,
			reactionIndex: menu.reactions.findIndex(({ data }) => (data as ReactionCollectorDrinkReaction).potion?.id === potionId)
		}));
		return response.filter(packet => !(packet instanceof ReactionCollectorStopPacket));
	}

	beforeEach(() => {
		inventory = [];
		for (const category of [ItemCategory.WEAPON, ItemCategory.ARMOR, ItemCategory.POTION, ItemCategory.OBJECT]) {
			carry(0, category, 0);
		}
		Object.assign(harness.row, {
			fightPointsLost: ENERGY_LOST, mapLinkId: null, insideCity: false
		});
		useLogsDatabase({
			...harness.logs, logItemSell: vi.fn().mockResolvedValue(undefined)
		});
		serveCommandsFromRow(harness);
		vi.spyOn(PlayerCookingRecipe, "collectFirstDoses").mockResolvedValue(undefined);
		vi.spyOn(InventorySlots, "getOfPlayer").mockImplementation(() => Promise.resolve([...inventory]));
		vi.spyOn(InventorySlot, "findOne").mockResolvedValue(null);
		vi.spyOn(InventorySlot, "destroy").mockImplementation(options => {
			const { slot } = options!.where as unknown as { slot: number };
			inventory = inventory.filter(item => item.itemCategory !== ItemCategory.POTION || item.slot !== slot);
			return Promise.resolve(1);
		});
	});

	it("gives its energy, takes the potion from the inventory and counts it for the missions", async () => {
		carry(RESERVE_SLOT, ItemCategory.POTION, ENERGY_POTION.id);

		const response = await choose(await openMenu(), ENERGY_POTION.id);

		expect(response).toEqual([
			makePacket(CommandDrinkPacketRes, {
				value: ENERGY_POTION.power, itemNature: ItemNature.ENERGY
			})
		]);
		expect(harness.row.fightPointsLost).toBe(ENERGY_LOST - ENERGY_POTION.power);
		expect(reservePotion()).toBeUndefined();
		expect(harness.missionUpdates.map(update => update.missionId)).toEqual(expect.arrayContaining(["drinkPotion", "drinkEnergyPotion"]));
		expect(BlockingUtils.isPlayerBlocked(APP_KEYCLOAK_ID)).toBe(false);
	});

	it("drinks nothing when the potion of the menu was used from another front end", async () => {
		carry(RESERVE_SLOT, ItemCategory.POTION, ENERGY_POTION.id);
		const menu = await openMenu();
		reservePotion()!.itemId = TIME_POTION_ID;

		expect(await choose(menu, ENERGY_POTION.id)).toEqual([makePacket(CommandDrinkCancelDrink, {})]);
		expect(harness.row.fightPointsLost).toBe(ENERGY_LOST);
		expect(reservePotion()?.itemId).toBe(TIME_POTION_ID);
		expect(harness.missionUpdates).toEqual([]);
	});

	it("keeps a time potion when the player entered a city since the menu was opened", async () => {
		carry(RESERVE_SLOT, ItemCategory.POTION, TIME_POTION_ID);
		const menu = await openMenu();
		harness.row.insideCity = true;

		expect(await choose(menu, TIME_POTION_ID)).toEqual([makePacket(CommandDrinkCancelDrink, {})]);
		expect(reservePotion()?.itemId).toBe(TIME_POTION_ID);
	});
});
