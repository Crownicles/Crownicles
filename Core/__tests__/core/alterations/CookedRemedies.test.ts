import {
	beforeEach, describe, expect, it, vi
} from "vitest";
import Player from "../../../src/core/database/game/models/Player";
import {
	drinkRemedyUnderLock, getCookedRemedyLocation, getRemedyPotion
} from "../../../src/core/alterations/CookedRemedies";
import {
	InventorySlot, InventorySlots
} from "../../../src/core/database/game/models/InventorySlot";
import PlayerCookingRecipe from "../../../src/core/database/game/models/PlayerCookingRecipe";
import Home, { Homes } from "../../../src/core/database/game/models/Home";
import { HomeLevel } from "../../../../Lib/src/types/HomeLevel";
import { PotionDataController } from "../../../src/data/Potion";
import {
	CookingRecipeData, CookingRecipeDataController
} from "../../../src/data/CookingRecipeData";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	ALTERATION_END_CAUSES, COOKED_REMEDIES, COOKED_REMEDY_AVAILABILITIES, CookedRemedy
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	ItemCategory, ItemNature
} from "../../../../Lib/src/constants/ItemConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	getMinCookingLevelForRecipeLevel, RecipeDiscoverySource
} from "../../../../Lib/src/constants/CookingConstants";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import {
	CommandDrinkCancelDrink, CommandDrinkPacketRes, CommandDrinkUselessRemedy
} from "../../../../Lib/src/packets/commands/CommandDrinkPacket";
import { runInFakeTransaction as underLock } from "../FakeTransaction";
import {
	PlayerValues, setupPlayerRowHarness, useLogsDatabase
} from "../database/models/PlayerRowFixture";

const NOW = Date.UTC(2026, 10, 21, 12);
const HOUR_MS = 3_600_000;
const REMEDY_SLOT = 2;

const harness = setupPlayerRowHarness();
const logItemSell = vi.fn().mockResolvedValue(undefined);

type HeldPotion = {
	slot: number;
	potionId: number;
};

let inventory: HeldPotion[] = [];
let discoveredRecipeIds: string[] = [];

// Level of the home of the player, null without a home: a home of level 1 has no furnace
let homeLevel: number | null = 2;

function playerWith(values: PlayerValues): Player {
	harness.row = {
		...harness.row,
		...values
	};
	return harness.caller();
}

function affectedBy(affection: Effect): PlayerValues {
	return {
		affectionId: affection.id,
		affectionStartDate: new Date(NOW - HOUR_MS),
		affectionEndDate: new Date(NOW + HOUR_MS),
		affectionLastsUntilTrigger: true,
		affectionHealthLost: 0
	};
}

function potionIdOf(remedy: CookedRemedy): number {
	return getRemedyPotion(remedy).id;
}

function hold(remedy: CookedRemedy): void {
	inventory.push({
		slot: REMEDY_SLOT,
		potionId: potionIdOf(remedy)
	});
}

function drink(player: Player, remedy: CookedRemedy, response: CrowniclesPacket[]): Promise<void> {
	return underLock(() => drinkRemedyUnderLock(player, {
		slot: REMEDY_SLOT,
		potion: getRemedyPotion(remedy)
	}, {
		response,
		notify: true,
		date: new Date(NOW)
	}));
}

function missionIds(): string[] {
	return harness.missionUpdates.map(update => update.missionId);
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
	useLogsDatabase({
		...harness.logs,
		logItemSell
	});
	logItemSell.mockClear();
	inventory = [];
	discoveredRecipeIds = [];
	homeLevel = 2;

	// A save persists the row the next lock reads
	vi.spyOn(Player.prototype, "save").mockImplementation(function(this: Player) {
		harness.row = { ...this.get({ plain: true }) };
		for (const field of this.changed() || []) {
			this.changed(field as keyof Player, false);
		}
		return Promise.resolve(this);
	});
	vi.spyOn(InventorySlots, "getOfPlayer").mockImplementation(() => Promise.resolve(inventory.map(held => ({
		slot: held.slot,
		itemId: held.potionId,
		itemCategory: ItemCategory.POTION,
		isPotion: () => true,
		getItem: () => PotionDataController.instance.getById(held.potionId) ?? null
	}) as unknown as InventorySlot)));
	vi.spyOn(InventorySlots, "removePotionIfHeld").mockImplementation((_playerId, slot, potionId) => {
		const index = inventory.findIndex(held => held.slot === slot && held.potionId === potionId);
		if (index === -1) {
			return Promise.resolve(false);
		}
		inventory.splice(index, 1);
		return Promise.resolve(true);
	});
	vi.spyOn(PlayerCookingRecipe, "getDiscoveredRecipeIds").mockImplementation(() => Promise.resolve(discoveredRecipeIds));
	vi.spyOn(Homes, "getOfPlayer").mockImplementation(() => Promise.resolve(homeLevel === null
		? null
		: { getLevel: () => HomeLevel.getByLevel(homeLevel ?? 0) } as unknown as Home));
});

describe("getRemedyPotion", () => {
	it("gives the remedy potion of each cooked remedy", () => {
		for (const remedy of Object.values(COOKED_REMEDIES)) {
			const potion = getRemedyPotion(remedy);

			expect(potion.remedy).toBe(remedy);
			expect(potion.nature).toBe(ItemNature.REMEDY);
		}
	});

	it("fails for a remedy without a potion", () => {
		expect(() => getRemedyPotion("unknownRemedy" as CookedRemedy)).toThrow("No potion for the cooked remedy unknownRemedy");
	});
});

function recipeById(recipeId: string): CookingRecipeData {
	const recipe = CookingRecipeDataController.instance.getById(recipeId);
	if (!recipe) {
		throw new Error(`No recipe ${recipeId}`);
	}
	return recipe;
}

describe("getCookedRemedyLocation", () => {
	it("finds a remedy held in the inventory, with its potion", async () => {
		hold(COOKED_REMEDIES.HEALING_BALM);

		expect(await getCookedRemedyLocation(playerWith({}), COOKED_REMEDIES.HEALING_BALM)).toEqual({
			remedy: COOKED_REMEDIES.HEALING_BALM,
			potionId: potionIdOf(COOKED_REMEDIES.HEALING_BALM),
			availability: COOKED_REMEDY_AVAILABILITIES.IN_INVENTORY
		});
	});

	it("tells to cook the herbal tea, whose recipe every player knows", async () => {
		hold(COOKED_REMEDIES.HOT_SOUP);

		expect((await getCookedRemedyLocation(playerWith({}), COOKED_REMEDIES.HERBAL_TEA)).availability)
			.toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN);
	});

	it("tells to cook a remedy whose recipe the player discovered, and the cooking level teaching it otherwise", async () => {
		const player = playerWith({});

		expect(await getCookedRemedyLocation(player, COOKED_REMEDIES.MOON_INFUSION)).toMatchObject({
			availability: COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN,
			learnedAtCookingLevel: getMinCookingLevelForRecipeLevel(recipeById("remedy_moon_infusion").level)
		});

		discoveredRecipeIds = ["remedy_moon_infusion"];

		expect(await getCookedRemedyLocation(player, COOKED_REMEDIES.MOON_INFUSION)).not.toHaveProperty("learnedAtCookingLevel");
		expect((await getCookedRemedyLocation(player, COOKED_REMEDIES.MOON_INFUSION)).availability)
			.toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN);
	});

	it("tells that a known recipe needs a home with a furnace, for a player without one", async () => {
		homeLevel = 1;

		expect((await getCookedRemedyLocation(playerWith({}), COOKED_REMEDIES.HERBAL_TEA)).availability)
			.toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN_WITHOUT_FURNACE);

		homeLevel = null;

		expect((await getCookedRemedyLocation(playerWith({}), COOKED_REMEDIES.HERBAL_TEA)).availability)
			.toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN_WITHOUT_FURNACE);
	});

	it("tells no cooking level for an unknown recipe learned another way", async () => {
		const balmRecipe = recipeById("remedy_healing_balm");
		vi.spyOn(CookingRecipeDataController.instance, "getRecipesOfPotion").mockReturnValue([{
			...balmRecipe, discoverySource: RecipeDiscoverySource.ISLAND_BOSS
		}] as CookingRecipeData[]);

		const location = await getCookedRemedyLocation(playerWith({}), COOKED_REMEDIES.HEALING_BALM);

		expect(location.availability).toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN);
		expect(location).not.toHaveProperty("learnedAtCookingLevel");
	});

	it("tells to cook a remedy as soon as one of its recipes is known", async () => {
		const player = playerWith({});
		const herbalTeaRecipe = CookingRecipeDataController.instance.getById("remedy_herbal_tea");
		const balmRecipe = CookingRecipeDataController.instance.getById("remedy_healing_balm");
		vi.spyOn(CookingRecipeDataController.instance, "getRecipesOfPotion").mockReturnValue([balmRecipe, herbalTeaRecipe] as CookingRecipeData[]);

		expect((await getCookedRemedyLocation(player, COOKED_REMEDIES.HOT_SOUP)).availability)
			.toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN);

		vi.spyOn(CookingRecipeDataController.instance, "getRecipesOfPotion").mockReturnValue([balmRecipe, balmRecipe] as CookingRecipeData[]);
		discoveredRecipeIds = ["remedy_healing_balm"];

		expect((await getCookedRemedyLocation(player, COOKED_REMEDIES.HOT_SOUP)).availability)
			.toBe(COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN);
	});
});

describe("drinkRemedyUnderLock", () => {
	it.each([
		{ expectedAffectionId: Effect.INJURED.id },
		{ expectedAffectionId: Effect.HURT.id, secondSlot: 0 }
	])("keeps both balms when the proposed treatment is no longer valid: %o", async proposal => {
		const player = playerWith(affectedBy(Effect.HURT));
		const potion = getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		inventory = [REMEDY_SLOT, 0].map(slot => ({ slot, potionId: potion.id }));
		vi.spyOn(InventorySlot, "findAll").mockResolvedValue(await InventorySlots.getOfPlayer(player.id, true));
		const response: CrowniclesPacket[] = [];

		await underLock(() => drinkRemedyUnderLock(player, {
			slot: REMEDY_SLOT, potion, ...proposal
		}, { response, notify: true }));

		expect(response).toEqual([expect.any(CommandDrinkCancelDrink)]);
		expect(inventory).toHaveLength(2);
		expect(harness.row.affectionId).toBe(Effect.HURT.id);
		expect(missionIds()).toEqual([]);
	});

	it.each([1, 2])("only finishes an injury when both doses are still held (%i left)", async count => {
		const player = playerWith(affectedBy(Effect.INJURED));
		const potion = getRemedyPotion(COOKED_REMEDIES.HEALING_BALM);
		inventory = [REMEDY_SLOT, 0].slice(0, count).map(slot => ({ slot, potionId: potion.id }));
		vi.spyOn(InventorySlot, "findAll").mockResolvedValue(await InventorySlots.getOfPlayer(player.id, true));
		const response: CrowniclesPacket[] = [];
		await underLock(() => drinkRemedyUnderLock(player, {
			slot: REMEDY_SLOT, secondSlot: 0, potion, expectedAffectionId: Effect.INJURED.id
		}, { response, notify: true }));
		if (count === 1) {
			expect(inventory).toHaveLength(1);
			expect(harness.row.affectionId).toBe(Effect.INJURED.id);
			expect(response[0]).toBeInstanceOf(CommandDrinkCancelDrink);
			return;
		}
		expect(inventory).toEqual([]);
		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(response[0]).toMatchObject({ remedyDoses: 2 });
		expect(missionIds().filter(id => id === "drinkPotion")).toHaveLength(2);
	});

	it("cures the affection the remedy is made for, and uses the remedy up", async () => {
		const player = playerWith(affectedBy(Effect.SICK));
		hold(COOKED_REMEDIES.HERBAL_TEA);
		const response: CrowniclesPacket[] = [];

		await drink(player, COOKED_REMEDIES.HERBAL_TEA, response);

		expect(harness.row.affectionId).toBe(Effect.NO_EFFECT.id);
		expect(inventory).toEqual([]);
		expect(response[0]).toBeInstanceOf(CommandDrinkPacketRes);
		expect(response[0]).toMatchObject({ itemNature: ItemNature.REMEDY });
		expect(response.filter(packet => packet instanceof PlayerAlterationEndedPacket)).toEqual([
			expect.objectContaining({
				alterationId: Effect.SICK.id,
				cause: ALTERATION_END_CAUSES.COOKED_REMEDY
			})
		]);
		expect(logItemSell).toHaveBeenCalledOnce();
	});

	it("counts the drink for the missions, but not for the rarity of the potions drunk", async () => {
		hold(COOKED_REMEDIES.HERBAL_TEA);

		await drink(playerWith(affectedBy(Effect.SICK)), COOKED_REMEDIES.HERBAL_TEA, []);

		expect(missionIds()).toEqual(expect.arrayContaining(["recoverAlteration", "drinkPotion", "havePotions"]));
		expect(missionIds()).not.toContain("drinkPotionRarity");
	});

	it.each([
		["no affection", { affectionId: Effect.NO_EFFECT.id }],
		["an affection it does not cure", affectedBy(Effect.HURT)],
		["an affection already over", {
			...affectedBy(Effect.SICK),
			affectionEndDate: new Date(NOW - 1),
			affectionLastsUntilTrigger: false
		}]
	])("refuses a remedy curing nothing, and keeps it, for a player with %s", async (_case, values) => {
		const player = playerWith(values);
		hold(COOKED_REMEDIES.HERBAL_TEA);
		const response: CrowniclesPacket[] = [];

		await drink(player, COOKED_REMEDIES.HERBAL_TEA, response);

		expect(response).toEqual([expect.any(CommandDrinkUselessRemedy)]);
		expect(inventory).toHaveLength(1);
		expect(harness.row.affectionId).toBe(values.affectionId);
		expect(missionIds()).toEqual([]);
	});

	it("judges the affection at the date of the drink", async () => {
		const player = playerWith({
			...affectedBy(Effect.SICK),
			affectionEndDate: new Date(NOW - 1),
			affectionLastsUntilTrigger: false
		});
		hold(COOKED_REMEDIES.HERBAL_TEA);

		await underLock(() => drinkRemedyUnderLock(player, {
			slot: REMEDY_SLOT,
			potion: getRemedyPotion(COOKED_REMEDIES.HERBAL_TEA)
		}, {
			response: [],
			notify: true,
			date: new Date(NOW - 2)
		}));

		expect(inventory).toEqual([]);
	});

	it("does not cure with a remedy no longer in its slot", async () => {
		const player = playerWith(affectedBy(Effect.SICK));
		const response: CrowniclesPacket[] = [];

		await drink(player, COOKED_REMEDIES.HERBAL_TEA, response);

		expect(response).toEqual([expect.any(CommandDrinkCancelDrink)]);
		expect(harness.row.affectionId).toBe(Effect.SICK.id);
		expect(missionIds()).toEqual([]);
	});
});
