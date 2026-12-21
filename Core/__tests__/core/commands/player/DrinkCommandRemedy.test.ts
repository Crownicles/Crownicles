import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import DrinkCommand from "../../../../src/commands/player/DrinkCommand";
import { InventorySlots } from "../../../../src/core/database/game/models/InventorySlot";
import {
	consumePotion, drinkHealthPotion
} from "../../../../src/core/utils/ItemUtils";
import { runUnderAlterationsLock } from "../../../../src/core/alterations/PlayerAlterations";
import { drinkRemedyUnderLock } from "../../../../src/core/alterations/CookedRemedies";
import {
	Potion, PotionDataController
} from "../../../../src/data/Potion";
import { ItemCategory } from "../../../../../Lib/src/constants/ItemConstants";
import { COOKED_REMEDIES } from "../../../../../Lib/src/constants/AlterationConstants";
import {
	ReactionCollectorDrink, ReactionCollectorDrinkReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import { Effect } from "../../../../../Lib/src/types/Effect";

type EndCallback = (collector: unknown, response: unknown[]) => Promise<void>;

let endCallback: EndCallback | undefined;
let drinkCollector: ReactionCollectorDrink;

vi.mock("../../../../src/core/utils/CommandUtils", () => ({
	commandRequires: () => (_target: unknown, _propertyKey: string, descriptor: PropertyDescriptor) => descriptor,
	CommandUtils: {
		DISALLOWED_EFFECTS: {
			NOT_STARTED_OR_DEAD_OR_JAILED: []
		}
	}
}));
vi.mock("../../../../src/core/database/game/models/InventorySlot");
vi.mock("../../../../src/core/database/game/models/PlayerCookingRecipe");
vi.mock("../../../../src/core/utils/ItemUtils");
vi.mock("../../../../src/core/utils/BlockingUtils");
vi.mock("../../../../src/core/alterations/PlayerAlterations", () => ({
	runUnderAlterationsLock: vi.fn((player: unknown, transition: (locked: unknown) => Promise<void>) => transition(player))
}));
vi.mock("../../../../src/core/alterations/CookedRemedies", () => ({
	drinkRemedyUnderLock: vi.fn()
}));
vi.mock("../../../../src/core/utils/ReactionsCollector", () => ({
	ReactionCollectorInstance: class {
		constructor(collector: ReactionCollectorDrink, _context: unknown, _options: unknown, callback: EndCallback) {
			drinkCollector = collector;
			endCallback = callback;
		}

		block(): this {
			return this;
		}

		build(): this {
			return this;
		}
	}
}));

const POTION_SLOT = 3;

describe("DrinkCommand, once a potion is chosen", () => {
	const player = {
		id: 42,
		keycloakId: "player-keycloak-id",
		insideCity: false,
		affectionId: Effect.SICK.id,
		getAffection: vi.fn(() => Effect.SICK),
		drinkPotion: vi.fn(),
		save: vi.fn()
	};

	function slotOf(potion: Potion): unknown {
		return {
			slot: POTION_SLOT,
			itemId: potion.id,
			itemCategory: ItemCategory.POTION,
			itemLevel: 0,
			itemEnchantmentId: null,
			isPotion: () => true,
			getItem: () => potion
		};
	}

	async function chooseTheOnlyPotion(potion: Potion): Promise<unknown[]> {
		vi.mocked(InventorySlots.getOfPlayer).mockResolvedValue([slotOf(potion) as never]);
		await new DrinkCommand().execute([] as never, player as never, {} as never, {} as never);
		const response: unknown[] = [];
		await endCallback?.({
			getFirstReaction: () => ({
				reaction: {
					type: ReactionCollectorDrinkReaction.name,
					data: {
						potion: {
							id: potion.id, itemCategory: ItemCategory.POTION
						},
						...potion.isRemedy() ? { cure: { affectionId: Effect.SICK.id, doses: 1 } } : {}
					}
				}
			})
		}, response);
		return response;
	}

	beforeEach(() => {
		vi.clearAllMocks();
		endCallback = undefined;
		player.getAffection.mockReturnValue(Effect.SICK);
	});

	it("drinks a remedy from its slot under the lock of the alterations", async () => {
		const herbalTea = PotionDataController.instance.getRemedyPotion(COOKED_REMEDIES.HERBAL_TEA) as Potion;

		const response = await chooseTheOnlyPotion(herbalTea);

		expect(runUnderAlterationsLock).toHaveBeenCalledWith(player, expect.any(Function));
		expect(drinkRemedyUnderLock).toHaveBeenCalledWith(player, {
			slot: POTION_SLOT, potion: herbalTea, expectedAffectionId: Effect.SICK.id
		}, {
			response, notify: true
		});
		expect(consumePotion).not.toHaveBeenCalled();
		expect(player.drinkPotion).not.toHaveBeenCalled();
	});

	it("uses the two displayed slots when the full treatment is selected", async () => {
		const balm = PotionDataController.instance.getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		if (!balm) {
			throw new Error("Missing balm");
		}
		player.getAffection.mockReturnValue(Effect.INJURED);
		const slot = slotOf(balm);
		vi.mocked(InventorySlots.getOfPlayer).mockResolvedValue([slot, Object.assign({}, slot, { slot: 0 })] as never);
		await new DrinkCommand().execute([], player as never, {} as never, {} as never);
		const reaction = drinkCollector.creationPacket("balm", 0).reactions[1];
		await endCallback?.({ getFirstReaction: () => ({ reaction }) }, []);
		expect(drinkRemedyUnderLock).toHaveBeenCalledWith(player, {
			slot: POTION_SLOT, secondSlot: 0, potion: balm, expectedAffectionId: Effect.INJURED.id
		}, expect.objectContaining({ notify: true }));
	});

	it("passes the selected slot to the atomic health potion flow, not the full cure", async () => {
		const healthPotion = PotionDataController.instance.getById(1) as Potion;

		await chooseTheOnlyPotion(healthPotion);

		expect(drinkHealthPotion).toHaveBeenCalledWith(expect.any(Array), healthPotion, player, POTION_SLOT);
		expect(player.drinkPotion).not.toHaveBeenCalled();
		expect(drinkRemedyUnderLock).not.toHaveBeenCalled();
	});
});
