import { renderHook } from "@testing-library/react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	DRINK_REACTION_KINDS, GENERIC_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { ItemNature } from "ws-packets/src/objects/ItemNature";
import {
	InventoryItem, ITEM_ACTIONS, useInventoryItemActions
} from "@/src/store/useInventoryItemActions";

type Resolver = (collector: ReactionCollectorCreation) => unknown;
const mockAttempt = jest.fn();
jest.mock("@/src/store/useInventoryMenus", () => ({
	INVENTORY_MENUS: {},
	useCommandMenus: (): object => ({
		pending: false, attempt: mockAttempt
	})
}));
jest.mock("@/src/store/useEquipmentActions", () => ({ useEquipmentActions: (): object => ({
	pending: false, submit: jest.fn()
}) }));
jest.mock("@/src/translations/i18n", () => ({ i18n: { t: (key: string): string => key } }));

const SOUP_ID = 100;

function potion(id: number, nature: ItemNature): InventoryItem {
	return {
		item: {
			id, itemCategory: 2, rarity: 1, nature, power: 1, maxPower: 1
		},
		kind: "potion",
		slot: 1,
		equipped: false
	};
}

function menu(...potionIds: number[]): ReactionCollectorCreation {
	return { reactions: [
		...potionIds.map(id => ({
			type: DRINK_REACTION_KINDS.POTION, data: { potion: { id } }
		})),
		{
			type: GENERIC_REACTION_KINDS.REFUSE, data: {}
		}
	] } as unknown as ReactionCollectorCreation;
}

/** What the app answers to the drink menu of the server when the player drinks this potion. */
async function resolutionOf(entry: InventoryItem, collector: ReactionCollectorCreation): Promise<unknown> {
	const { result } = await renderHook(() => useInventoryItemActions());
	await result.current.run(ITEM_ACTIONS.DRINK, entry);
	return (mockAttempt.mock.calls.at(-1)?.[2] as Resolver)(collector);
}

describe("drinking a potion from the inventory", () => {
	const soup = potion(SOUP_ID, ItemNature.REMEDY);

	it("drinks the tapped remedy at once", async () => {
		expect(await resolutionOf(soup, menu(7, SOUP_ID))).toBe(1);
	});

	it("closes the menu and says so when the remedy cures nothing, rather than offering the other potions", async () => {
		expect(await resolutionOf(soup, menu(7, 8))).toEqual({
			reactionIndex: 2, message: "app:inventoryActions.thisRemedyUseless"
		});
	});

	it("lets the player choose between one dose and two", async () => {
		expect(await resolutionOf(soup, menu(SOUP_ID, SOUP_ID))).toBeNull();
	});

	it("drinks the first of two identical ordinary potions", async () => {
		expect(await resolutionOf(potion(7, ItemNature.HEALTH), menu(7, 7))).toBe(0);
	});
});
