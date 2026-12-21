import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import DrinkCommand from "../../../../src/commands/player/DrinkCommand";
import { InventorySlots } from "../../../../src/core/database/game/models/InventorySlot";
import { PotionDataController } from "../../../../src/data/Potion";
import { Effect } from "../../../../../Lib/src/types/Effect";
import { COOKED_REMEDIES } from "../../../../../Lib/src/constants/AlterationConstants";
import { makeInventorySlot } from "../../report/CityPlayerFixture";
import { ItemCategory, ItemNature } from "../../../../../Lib/src/constants/ItemConstants";

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: {
			NOT_STARTED_OR_DEAD_OR_JAILED: []
		}
	}
}));
vi.mock("../../../../src/core/database/game/models/PlayerCookingRecipe");
vi.mock("../../../../src/core/utils/ItemUtils");

describe("DrinkCommand", () => {
	const player = {
		id: 42,
		keycloakId: "player-keycloak-id",
		insideCity: false,
		getAffection: vi.fn<() => Effect | null>(() => null),
		asleep: false,
		canShortenActivityWithTimePotion(): boolean {
			return !this.asleep;
		}
	};
	const timePotionSlot = {
		itemId: 1,
		itemCategory: ItemCategory.POTION,
		itemLevel: 0,
		itemEnchantmentId: null,
		isPotion: () => true,
		getItem: () => ({
			id: 1,
			nature: ItemNature.TIME_SPEEDUP,
			getDisplayPacket: () => ({ id: 1, nature: ItemNature.TIME_SPEEDUP }),
			isFightPotion: () => false
		})
	};
	const healthPotionSlot = {
		...timePotionSlot,
		getItem: () => ({
			id: 2,
			nature: ItemNature.HEALTH,
			getDisplayPacket: () => ({ id: 2, nature: ItemNature.HEALTH }),
			isFightPotion: () => false
		})
	};

	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(InventorySlots, "getOfPlayer").mockResolvedValue([timePotionSlot as never]);
		player.getAffection.mockReturnValue(null);
		player.insideCity = false;
		player.asleep = false;
	});

	async function executeCommand(): Promise<unknown[]> {
		const response: unknown[] = [];
		await new DrinkCommand().execute(response as never, player as never, {} as never, {} as never);
		return response;
	}

	it("offers time potions whenever the player is outside a city", async () => {
		const response = await executeCommand();

		expect(response[0]?.constructor.name).toBe("ReactionCollectorCreationPacket");
	});

	it("hides time potions while the player is inside a city", async () => {
		player.insideCity = true;

		const response = await executeCommand();

		expect(response[0]?.constructor.name).toBe("CommandDrinkNoAvailablePotion");
	});

	it("hides time potions during an activity they cannot shorten: nobody drinks while asleep", async () => {
		player.asleep = true;

		const response = await executeCommand();

		expect(response[0]?.constructor.name).toBe("CommandDrinkNoAvailablePotion");
	});

	it("keeps regular potions available inside a city", async () => {
		player.insideCity = true;
		vi.mocked(InventorySlots.getOfPlayer).mockResolvedValue([healthPotionSlot as never]);

		const response = await executeCommand();

		expect(response[0]?.constructor.name).toBe("ReactionCollectorCreationPacket");
	});

	it("puts effective remedies first, with the actual outcome, and omits ineffective remedies", async () => {
		player.getAffection.mockReturnValue(Effect.FEVERISH);
		vi.mocked(InventorySlots.getOfPlayer).mockResolvedValue([1, 98, 102, 100].map((itemId, slot) =>
			makeInventorySlot({ itemCategory: ItemCategory.POTION, itemId, slot })));
		const [packet] = await executeCommand();
		expect(packet).toMatchObject({ reactions: [
			{ data: { cure: { doses: 1, affectionId: "feverish", remainingAffectionId: "freezing" } } },
			{ data: { cure: { doses: 1, affectionId: "feverish", remainingAffectionId: "sick" } } },
			{ data: { potion: { nature: ItemNature.HEALTH } } },
			{ type: "ReactionCollectorRefuseReaction" }
		] });
	});

	it("offers the full treatment only with two separate doses of balm", async () => {
		player.getAffection.mockReturnValue(Effect.INJURED);
		const balm = PotionDataController.instance.getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		if (!balm) {
			throw new Error("Missing healing balm");
		}
		const slots = [0, 1].map(slot => makeInventorySlot({ itemCategory: ItemCategory.POTION, itemId: balm.id, slot }));
		vi.mocked(InventorySlots.getOfPlayer).mockResolvedValueOnce(slots.slice(0, 1)).mockResolvedValueOnce(slots);
		const partial = { data: { cure: { doses: 1, affectionId: "injured", remainingAffectionId: "hurt" } } };
		const cancel = { type: "ReactionCollectorRefuseReaction" };
		expect((await executeCommand())[0]).toMatchObject({ reactions: [partial, cancel] });
		expect((await executeCommand())[0]).toMatchObject({ reactions: [partial, { data: { cure: { doses: 2, affectionId: "injured" } } }, cancel] });
	});
});
