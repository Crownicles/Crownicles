import {
	act, fireEvent, render, screen, waitFor, within
} from "@testing-library/react-native";
import {
	Inventory, InventoryData
} from "@/src/components/Inventory";
import { GameClient } from "@/src/networking/GameClient";
import { EquipActionReq } from "ws-packets/src/fromClient/EquipActionReq";
import { SellReq } from "ws-packets/src/fromClient/SellReq";
import { SkyObserveReq } from "ws-packets/src/fromClient/SkyObserveReq";
import { SkyObserveRes } from "ws-packets/src/fromServer/sky/SkyObserveRes";
import { makeFromServerPacket } from "ws-packets/src/MakePackets";
import { EquipActionRes } from "ws-packets/src/fromServer/equip/EquipActionRes";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, SELL_DATA_KINDS, SELL_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { EQUIP_ACTIONS } from "ws-packets/src/objects/EquipCategoryData";
import { ItemNature } from "ws-packets/src/objects/ItemNature";
import { PlantId } from "ws-packets/src/objects/PlantId";
import { renderWithGameQuery } from "@/src/testing/testUtils";
import { CommandRejected } from "ws-packets/src/fromServer/common/CommandRejected";
import { COMMAND_REJECTIONS } from "ws-packets/src/objects/CommandRejection";
import { equippedItemStore } from "@/src/store/EquippedItemStore";
import { GameQueryProvider } from "@/src/store/GameQueryProvider";

const mockTrack = jest.fn();
const mockAnswer = jest.fn();
jest.mock("@/src/collectors/CollectorsContext", () => ({ useCollectors: () => ({
	track: mockTrack, answerWithoutShowing: mockAnswer
}) }));
jest.mock("@/src/AppIcons", () => ({ AppIcons: {
	getIconOrNull: (): null => null, getIcon: (): string => ""
} }));
jest.mock("@/src/translations/i18n", () => {
	const texts: Record<string, (options?: Record<string, unknown>) => string> = {
		"models:materials.101": () => "Plume",
		"models:materials.102": () => "Écorce",
		"models:materials.103": () => "Acier",
		"models:materials.104": () => "Bois",
		"app:profile.formats.progress": options => `${options?.value} / ${options?.max}`,
		"items:attack": options => `attack ${Number(options?.value)}`,
		"app:inventory.itemSummary": options => String(options?.details),
		"app:inventory.usages": options => `${options?.usages}/${options?.max} uses`,
		"app:inventory.stat": options => String(options?.value)
	};
	return { i18n: { t: (key: string, options?: Record<string, unknown>): string => texts[key]?.(options) ?? key } };
});

function inventory(): InventoryData {
	const weapon = {
		id: 7,
		rarity: 1,
		itemCategory: 0,
		itemLevel: 2,
		attack: {
			baseValue: 5, upgradeValue: 1, maxValue: 10
		},
		defense: {
			baseValue: 0, upgradeValue: 0, maxValue: 0
		},
		speed: {
			baseValue: 0, upgradeValue: 0, maxValue: 0
		}
	};
	return {
		weapon,
		armor: {
			...weapon, id: 9, itemCategory: 1
		},
		potion: {
			id: 43, itemCategory: 2, rarity: 1, nature: ItemNature.ATTACK, power: 20, maxPower: 20
		},
		object: {
			id: 2, itemCategory: 3, rarity: 3, nature: ItemNature.MONEY, power: 60, maxPower: 60
		},
		backupWeapons: [
			{
				display: weapon, slot: 2, sellPrice: 50
			}
		],
		backupArmors: [],
		backupPotions: [],
		backupObjects: [],
		slots: {
			weapons: 3, armors: 1, potions: 1, objects: 1
		},
		materials: [
			{
				materialId: 11, quantity: 42
			}
		],
		pendingDoses: 0,
		plants: {
			seed: PlantId.COMMON_HERB,
			plantSlots: [
				{
					plantId: PlantId.COMMON_HERB, slot: 2
				}
			],
			maxPlantSlots: 3,
			linkedToHomeStorage: false
		}
	};
}

describe("inventory views", () => {
	afterEach(() => jest.restoreAllMocks());
	it("shows the server artifact ownership alongside equipped items", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} artifacts={{
			hasTalisman: true, hasCloneTalisman: false, hasRemoteHarvestTalisman: true, hasVeilTalisman: false
		}} />);
		expect(screen.getByText("models:weapons.7")).toBeTruthy();
		expect(screen.getAllByText(/^app:inventory\.artifacts\.(?!title)/u)).toHaveLength(2);
		expect(screen.queryByText("commands:inventory.observeSky")).toBeNull();
		expect(screen.getByText(/items:potionsNatures\.3/)).toBeTruthy();
		expect(screen.getByText(/items:objectsNatures\.6/)).toBeTruthy();
	});

	it("observes the sky with the telescope the astronomer gave", async () => {
		const sky = makeFromServerPacket(SkyObserveRes, {
			hasTelescope: true, moonPhase: "fullMoon", isNight: true
		});
		const request = jest.spyOn(GameClient, "request").mockResolvedValue({
			kind: "answer", packet: sky
		});
		await renderWithGameQuery(<Inventory inventoryData={inventory()} artifacts={{ specialItems: ["telescope"] }} />);
		await fireEvent.press(screen.getByText("commands:inventory.observeSky"));
		expect(request).toHaveBeenCalledWith(expect.any(SkyObserveReq), SkyObserveRes);
		expect(await screen.findByText("commands:sky.idle")).toBeTruthy();
		expect(screen.getByText("app:sky.putAway")).toBeTruthy();
	});

	it("tells why the sky cannot be observed", async () => {
		jest.spyOn(GameClient, "request").mockResolvedValue({ kind: "timeout" });
		await renderWithGameQuery(<Inventory inventoryData={inventory()} artifacts={{ specialItems: ["telescope"] }} />);
		await fireEvent.press(screen.getByText("commands:inventory.observeSky"));
		expect(await screen.findByText("app:common.connectionError")).toBeTruthy();
	});

	it("keeps the remedy pocket apart, with the free doses still waiting for a place", async () => {
		const data = inventory();
		data.remedyPocket = {
			id: 100, itemCategory: 2, rarity: 1, nature: ItemNature.REMEDY, power: 1, maxPower: 1, remedy: "hotSoup"
		};
		data.pendingDoses = 2;
		await renderWithGameQuery(<Inventory inventoryData={data} artifacts={{}} />);
		expect(screen.getByText("app:inventory.remedyPocket")).toBeTruthy();
		expect(screen.getByText("models:potions.100")).toBeTruthy();
		expect(screen.queryByText("app:inventory.emptyRemedyPocket")).toBeNull();
		expect(screen.getByText("app:inventory.pendingDoses")).toBeTruthy();
	});

	it("tells on the closed row how many uses a multi-use potion has left", async () => {
		const data = inventory();
		data.potion = {
			...data.potion, usages: 2, maxUsages: 3
		};
		await renderWithGameQuery(<Inventory inventoryData={data} />);
		expect(screen.getByText("items:rarities.1 · items:potionsNatures.3 · 2/3 uses")).toBeTruthy();
	});

	it("writes each reserve row as Discord does and excludes the equipped slot from capacity", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.reserve" }));
		expect(screen.getByText("items:rarities.1 · app:inventory.level · 6")).toBeTruthy();
		expect(screen.queryByText("app:equipment.slot")).toBeNull();
		expect(screen.getByText("1 / 2")).toBeTruthy();
		expect(screen.getAllByText("0 / 0")).toHaveLength(3);
	});
	it("formats large capped statistics, the full value struck out in the row and in the details", async () => {
		const data = inventory();
		data.weapon.attack = {
			baseValue: 1400, upgradeValue: 100, maxValue: 1250
		};
		await renderWithGameQuery(<Inventory inventoryData={data} />);
		expect(screen.getByLabelText(/items:rarities\.1 · app:inventory\.level · app:inventory\.heldBack/u)).toBeTruthy();
		const row = screen.getByRole("button", { name: "models:weapons.7" });
		expect(row.props.accessibilityValue.text).toBe("items:rarities.1 · app:inventory.level · app:inventory.heldBack");
		await fireEvent.press(row);
		expect(screen.getAllByText((1250).toLocaleString()).length).toBeGreaterThan(0);
		for (const full of screen.getAllByText((1500).toLocaleString())) {
			expect(full).toHaveStyle({ textDecorationLine: "line-through" });
		}
		expect(screen.queryByText(/NaN/)).toBeNull();
	});

	it("switches between the material and plant payloads", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.materials" }));
		expect(screen.getByText("models:materials.11")).toBeTruthy();
		expect(screen.getByText("42")).toBeTruthy();
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.plants" }));
		expect(screen.getByText("app:inventory.seed")).toBeTruthy();
		expect(screen.getByText("1 / 3")).toBeTruthy();
		expect(screen.queryByText("commands:inventory.plantsLinkedToHomeStorage")).toBeNull();
	});

	it("tells that the plants are delivered to the home chest once the inventory is linked to it", async () => {
		const data = inventory();
		data.plants = {
			...data.plants!, linkedToHomeStorage: true
		};
		await renderWithGameQuery(<Inventory inventoryData={data} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.plants" }));
		expect(screen.getByText("commands:inventory.plantsLinkedToHomeStorage")).toBeTruthy();
	});

	it("lists the materials in the alphabetical order of their names, accents included", async () => {
		const data = inventory();
		data.materials = [
			101,
			102,
			103,
			104
		].map(materialId => ({
			materialId, quantity: 1
		}));
		await renderWithGameQuery(<Inventory inventoryData={data} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.materials" }));
		expect(screen.getAllByText(/^(Plume|Écorce|Acier|Bois)$/).map(row => String(row.props.children).trim())).toEqual([
			"Acier",
			"Bois",
			"Écorce",
			"Plume"
		]);
	});

	it("keeps the seed apart from the plants, which are counted against the slots without naming them", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.plants" }));
		expect(screen.getByText("app:inventory.seed")).toBeTruthy();
		expect(screen.getAllByText("models:plants.1")).toHaveLength(2);
		expect(screen.getByText("1 / 3")).toBeTruthy();
		expect(screen.queryByText("app:inventory.plantSlot")).toBeNull();
		expect(screen.queryByText("app:profile.values.none")).toBeNull();
	});

	it("says that no seed is carried, in a sentence of its own", async () => {
		const data = inventory();
		data.plants = {
			...data.plants!, seed: undefined, plantSlots: []
		};
		await renderWithGameQuery(<Inventory inventoryData={data} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.plants" }));
		expect(screen.getByText("app:inventory.noSeed")).toBeTruthy();
		expect(screen.getByText("app:inventory.noCarriedPlants")).toBeTruthy();
		expect(screen.getByText("0 / 3")).toBeTruthy();
		expect(screen.queryByText("app:profile.values.none")).toBeNull();
	});

	it("equips a reserve item from its own row", async () => {
		const packet = Object.assign(new EquipActionRes(), {
			success: true, categories: []
		});
		const request = jest.spyOn(GameClient, "request").mockResolvedValue({
			kind: "answer", packet
		});
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.reserve" }));
		await fireEvent.press(screen.getByRole("button", { name: "models:weapons.7" }));

		// Weighed against the item worn before it takes its place.
		expect(screen.getByText("app:equipment.equipped")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "app:inventory.actions.equip" }));

		await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
		const sent = request.mock.calls[0][0];
		expect(sent).toBeInstanceOf(EquipActionReq);
		expect(sent).toMatchObject({
			action: EQUIP_ACTIONS.EQUIP, itemCategory: 0, slot: 2
		});
		await waitFor(() => expect(equippedItemStore.getSnapshot()).toMatchObject({
			item: { id: 7 }, replaced: { id: 7 }
		}));
		equippedItemStore.dismiss();
	});

	it("sells the tapped item only after a second tap, answering the server menu with it", async () => {
		const packet = Object.assign(new ReactionCollectorCreation(), {
			id: "sell",
			endTime: Date.now() + 60_000,
			data: {
				type: SELL_DATA_KINDS.COLLECTOR, data: {}
			},
			reactions: [
				{
					type: SELL_REACTION_KINDS.ITEM,
					data: {
						item: {
							id: 9, category: 1
						},
						slot: 1,
						price: 30
					}
				},
				{
					type: SELL_REACTION_KINDS.ITEM,
					data: {
						item: {
							id: 7, category: 0
						},
						slot: 2,
						price: 50
					}
				},
				{
					type: GENERIC_REACTION_KINDS.REFUSE, data: {}
				}
			]
		});
		const request = jest.spyOn(GameClient, "request").mockResolvedValue({
			kind: "answer", packet
		});
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.reserve" }));
		await fireEvent.press(screen.getByRole("button", { name: "models:weapons.7" }));
		await fireEvent.press(screen.getByRole("button", { name: "app:inventory.actions.sell" }));
		expect(screen.getByText("app:sale.confirmSellFor")).toBeTruthy();
		expect(request).not.toHaveBeenCalled();

		await fireEvent.press(screen.getByRole("button", { name: "app:inventory.actions.confirm" }));
		await waitFor(() => expect(mockAnswer).toHaveBeenCalledWith("sell", 1));
		expect(request.mock.calls[0][0]).toBeInstanceOf(SellReq);
		expect(mockTrack).not.toHaveBeenCalled();
	});

	it("tells what the enchantment does, and that it goes with the item sold", async () => {
		const enchanted = inventory();
		const weapon = enchanted.backupWeapons!.find(({ display }) => display.id === 7)!;
		Object.assign(weapon.display, { itemEnchantmentId: "pveAttack3" });
		await renderWithGameQuery(<Inventory inventoryData={enchanted} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.reserve" }));
		await fireEvent.press(screen.getByRole("button", { name: "models:weapons.7" }));
		expect(screen.getByText("app:city.enchantmentEffects.pveAttack")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "app:inventory.actions.sell" }));
		expect(screen.getByText("app:sale.confirmSellFor app:sale.losesEnchantment")).toBeTruthy();
	});

	it("keeps the server's refusal of a sale in the item sheet where it was asked, the item kept", async () => {
		mockAnswer.mockClear();
		const request = jest.spyOn(GameClient, "request").mockResolvedValue({
			kind: "rejected", packet: Object.assign(new CommandRejected(), { rejection: { type: COMMAND_REJECTIONS.LOCATION } })
		});
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("tab", { name: "app:inventory.views.reserve" }));
		await fireEvent.press(screen.getByRole("button", { name: "models:weapons.7" }));
		await fireEvent.press(screen.getByRole("button", { name: "app:inventory.actions.sell" }));
		await fireEvent.press(screen.getByRole("button", { name: "app:inventory.actions.confirm" }));
		await waitFor(() => expect(request).toHaveBeenCalled());

		const sheet = screen.getByTestId("inventory-item-weapon-2");
		expect(await within(sheet).findByText("app:requirements.location")).toBeTruthy();
		expect(within(sheet).getByRole("button", { name: "app:inventory.actions.sell" })).toBeTruthy();
		expect(mockAnswer).not.toHaveBeenCalled();
	});

	it("offers no drink for a fight potion, only to put it away", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		await fireEvent.press(screen.getByRole("button", { name: "models:potions.43" }));
		expect(screen.queryByRole("button", { name: "app:inventory.actions.drink" })).toBeNull();
		expect(screen.getByRole("button", { name: "app:inventory.actions.deposit" })).toBeTruthy();
	});

	it("says on the worn object that the daily bonus is on cooldown, folded or not", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} dailyBonusAvailableAt={Date.now() + 3_600_000} />);
		expect(screen.getByText("app:dailyBonus.locked")).toBeTruthy();
		expect(within(screen.getByRole("button", { name: "models:objects.2" })).queryByText("1")).toBeNull();
		await fireEvent.press(screen.getByRole("button", { name: "models:objects.2" }));
		expect(screen.getByText("app:dailyBonus.locked")).toBeTruthy();
		expect(screen.getByRole("button", { name: "app:inventory.actions.daily" })).toBeDisabled();
	});

	it("leaves the daily bonus open once its delay has run out", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} dailyBonusAvailableAt={Date.now() - 1} dailyBonusToClaim={1} />);
		expect(within(screen.getByRole("tab", { name: "app:inventory.views.equipped" })).getByTestId("count-badge")).toBeTruthy();
		expect(within(screen.getByRole("button", { name: "models:objects.2" })).getByText("1")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "models:objects.2" }));
		expect(screen.queryByText("app:dailyBonus.locked")).toBeNull();
		expect(screen.getByRole("button", { name: "app:inventory.actions.daily" })).toBeEnabled();
		expect(within(screen.getByRole("button", { name: "app:inventory.actions.daily" })).getByTestId("count-badge")).toBeTruthy();
	});

	it("lifts the daily bonus lock once its delay runs out while the screen stays open", async () => {
		jest.useFakeTimers({ now: Date.UTC(2026, 9, 15, 12) });
		try {
			await renderWithGameQuery(<Inventory inventoryData={inventory()} dailyBonusAvailableAt={Date.now() + 20_000} />);
			await fireEvent.press(screen.getByRole("button", { name: "models:objects.2" }));
			expect(screen.getByRole("button", { name: "app:inventory.actions.daily" })).toBeDisabled();
			await act(async () => {
				jest.advanceTimersByTime(30_000);
			});
			expect(screen.getByRole("button", { name: "app:inventory.actions.daily" })).toBeEnabled();
		}
		finally {
			jest.useRealTimers();
		}
	});

	it("guides to the reserve instead when only a stored object gives the daily bonus", async () => {
		const data = inventory();
		data.backupObjects = [
			{
				display: data.object, slot: 1, sellPrice: 30
			}
		];
		data.object = {
			...data.object, id: 3, nature: ItemNature.ATTACK
		};
		await renderWithGameQuery(<Inventory inventoryData={data} dailyBonusAvailableAt={Date.now() - 1} dailyBonusToClaim={1} />);
		expect(within(screen.getByRole("tab", { name: "app:inventory.views.equipped" })).queryByTestId("count-badge")).toBeNull();
		const reserve = screen.getByRole("tab", { name: "app:inventory.views.reserve" });
		expect(within(reserve).getByTestId("count-badge")).toBeTruthy();
		await fireEvent.press(reserve);
		expect(within(screen.getByRole("button", { name: "models:objects.2" })).getByTestId("count-badge")).toBeTruthy();
		await fireEvent.press(screen.getByRole("button", { name: "models:objects.2" }));
		expect(within(screen.getByRole("button", { name: "app:inventory.actions.daily" })).getByTestId("count-badge")).toBeTruthy();
	});

	it("does not show claim guidance until the reward counter is known", async () => {
		await renderWithGameQuery(<Inventory inventoryData={inventory()} />);
		expect(screen.queryByTestId("count-badge")).toBeNull();
		await fireEvent.press(screen.getByRole("button", { name: "models:objects.2" }));
		expect(screen.queryByTestId("count-badge")).toBeNull();
	});

	it("removes the entire guidance when the refreshed bonus goes back on cooldown", async () => {
		const data = inventory();
		const view = await render(<Inventory inventoryData={data} dailyBonusAvailableAt={Date.now() - 1} dailyBonusToClaim={1} />, { wrapper: GameQueryProvider });
		await fireEvent.press(screen.getByRole("button", { name: "models:objects.2" }));
		expect(screen.getAllByTestId("count-badge")).toHaveLength(3);

		await view.rerender(<Inventory inventoryData={data} dailyBonusAvailableAt={Date.now() + 3_600_000} dailyBonusToClaim={0} />);
		expect(screen.queryByTestId("count-badge")).toBeNull();
		expect(screen.getByRole("button", { name: "app:inventory.actions.daily" })).toBeDisabled();
	});
});
