import Player from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	ALTERATION_END_CAUSES, ALTERATION_SLOTS, COOKED_REMEDY_AVAILABILITIES, CookedRemedy, CookedRemedyAvailability
} from "../../../../Lib/src/constants/AlterationConstants";
import { CookedRemedyLocation } from "../../../../Lib/src/types/AlterationTypes";
import {
	InventorySlot, InventorySlots
} from "../database/game/models/InventorySlot";
import {
	PotionDataController, RemedyPotion
} from "../../data/Potion";
import { CookingRecipeDataController } from "../../data/CookingRecipeData";
import PlayerCookingRecipe from "../database/game/models/PlayerCookingRecipe";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandDrinkCancelDrink, CommandDrinkPacketRes, CommandDrinkUselessRemedy
} from "../../../../Lib/src/packets/commands/CommandDrinkPacket";
import {
	AlterationNotice, cureAffectionUnderLock, endAlterationUnderLock
} from "./PlayerAlterations";
import { checkDrinkPotionMissions } from "../utils/ItemUtils";
import { crowniclesInstance } from "../../app";
import { Homes } from "../database/game/models/Home";
import { ItemCategory } from "../../../../Lib/src/constants/ItemConstants";
import { scheduleAfterCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	getMinCookingLevelForRecipeLevel, RecipeDiscoverySource
} from "../../../../Lib/src/constants/CookingConstants";

/**
 * A remedy potion held in a potion slot of the inventory
 */
export type HeldRemedy = {
	slot: number;
	secondSlot?: number;
	potion: RemedyPotion;
	expectedAffectionId?: string;
};

/**
 * The potion of a cooked remedy: each cooked remedy has exactly one (checked by the data tests)
 * @param remedy
 */
export function getRemedyPotion(remedy: CookedRemedy): RemedyPotion {
	const potion = PotionDataController.instance.getRemedyPotion(remedy);
	if (!potion?.isRemedy()) {
		throw new Error(`No potion for the cooked remedy ${remedy}`);
	}
	return potion;
}

function holdsPotion(slots: InventorySlot[], potionId: number): boolean {
	return slots.some(slot => slot.isPotion() && slot.itemId === potionId);
}

/**
 * Whether the player knows a recipe brewing the potion: known by default, or discovered
 */
async function knowsRecipeOf(player: Player, potionId: number): Promise<boolean> {
	const recipes = CookingRecipeDataController.instance.getRecipesOfPotion(potionId);
	if (recipes.some(recipe => recipe.discoveredByDefault)) {
		return true;
	}
	const discoveredIds = await PlayerCookingRecipe.getDiscoveredRecipeIds(player);
	return recipes.some(recipe => discoveredIds.includes(recipe.id));
}

/**
 * The lowest cooking level teaching a recipe brewing the potion, undefined when none of its recipes is learned this way
 */
function cookingLevelTeachingRecipeOf(potionId: number): number | undefined {
	const cookingLevels = CookingRecipeDataController.instance.getRecipesOfPotion(potionId)
		.filter(recipe => recipe.discoverySource === RecipeDiscoverySource.COOKING_LEVEL)
		.map(recipe => getMinCookingLevelForRecipeLevel(recipe.level))
		.filter(cookingLevel => cookingLevel !== null);
	return cookingLevels.length > 0 ? Math.min(...cookingLevels) : undefined;
}

/**
 * Whether the player has a home with a furnace, where the remedies are cooked
 */
async function hasFurnace(player: Player): Promise<boolean> {
	const home = await Homes.getOfPlayer(player.id);
	return (home?.getLevel()?.features.cookingSlots ?? 0) > 0;
}

async function getAvailability(player: Player, potionId: number): Promise<CookedRemedyAvailability> {
	if (holdsPotion(await InventorySlots.getOfPlayer(player.id, true), potionId)) {
		return COOKED_REMEDY_AVAILABILITIES.IN_INVENTORY;
	}
	if (!await knowsRecipeOf(player, potionId)) {
		return COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN;
	}
	return await hasFurnace(player) ? COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN : COOKED_REMEDY_AVAILABILITIES.RECIPE_KNOWN_WITHOUT_FURNACE;
}

/**
 * Where the player can find a cooked remedy: in the inventory first, else to cook at the furnace with a known recipe (a
 * home with a furnace is needed), else nowhere yet, with the cooking level teaching its recipe. Tells the player how to cure an affection (the « Se
 * soigner » menu, the refusals, the report)
 * @param player
 * @param remedy
 * @returns the remedy, its potion (to show its name and emoji) and where to find it
 */
export async function getCookedRemedyLocation(player: Player, remedy: CookedRemedy): Promise<CookedRemedyLocation> {
	const potion = getRemedyPotion(remedy);
	const availability = await getAvailability(player, potion.id);
	const learnedAtCookingLevel = availability === COOKED_REMEDY_AVAILABILITIES.RECIPE_UNKNOWN ? cookingLevelTeachingRecipeOf(potion.id) : undefined;
	return {
		remedy,
		potionId: potion.id,
		availability,
		...learnedAtCookingLevel === undefined ? {} : { learnedAtCookingLevel }
	};
}

async function takeDosesUnderLock(player: Locked<Player>, held: HeldRemedy): Promise<boolean> {
	if (held.secondSlot === undefined) {
		return InventorySlots.removePotionIfHeld(player.id, held.slot, held.potion.id);
	}
	const slots = [held.slot, held.secondSlot];
	const heldSlots = await InventorySlot.findAll({
		where: {
			playerId: player.id, itemCategory: ItemCategory.POTION, itemId: held.potion.id, slot: slots
		},
		lock: true
	});
	if (heldSlots.length !== slots.length) {
		return false;
	}
	for (const slot of slots) {
		if (!await InventorySlots.removePotionIfHeld(player.id, slot, held.potion.id)) {
			throw new Error("A locked remedy slot changed during a two-dose treatment");
		}
	}
	return true;
}

/**
 * Drink a remedy of the inventory. A remedy that cures no current affection of the player is refused and kept; otherwise
 * it leaves its slot and cures the affection. The caller holds the player and missions locks
 * @param player
 * @param heldRemedy - The remedy and the slot it was chosen in
 * @param notice - Where the drink and the cure are told
 */
export async function drinkRemedyUnderLock(player: Locked<Player>, heldRemedy: HeldRemedy, notice: AlterationNotice): Promise<void> {
	const {
		potion, secondSlot, expectedAffectionId
	} = heldRemedy;
	const { response } = notice;
	const affection = player.getAffection(notice.date ?? new Date());
	if (!affection?.isCuredBy(potion.remedy)) {
		response.push(makePacket(CommandDrinkUselessRemedy, {}));
		return;
	}
	const doubleDose = secondSlot !== undefined;
	if ((expectedAffectionId && affection.id !== expectedAffectionId)
		|| (doubleDose && !affection.canFinishWithSecondDose(potion.remedy))
		|| !await takeDosesUnderLock(player, heldRemedy)) {
		response.push(makePacket(CommandDrinkCancelDrink, {}));
		return;
	}
	const doses = doubleDose ? 2 : 1;
	response.push(makePacket(CommandDrinkPacketRes, {
		value: potion.power,
		itemNature: potion.nature,
		remedyDoses: doses
	}));
	if (doubleDose) {
		await endAlterationUnderLock(player, {
			...notice, slot: ALTERATION_SLOTS.AFFECTION, cause: ALTERATION_END_CAUSES.COOKED_REMEDY, cookedRemedy: potion.remedy
		});
	}
	else {
		await cureAffectionUnderLock(player, potion.remedy, notice);
	}
	const inventory = await InventorySlots.getOfPlayer(player.id, true);
	for (let i = 0; i < doses; i++) {
		await checkDrinkPotionMissions(response, player, potion, inventory);
		scheduleAfterCommit(async () => {
			await crowniclesInstance?.logsDatabase.logItemSell(player.keycloakId, potion);
		}, error => CrowniclesLogger.errorWithObj("Failed to log remedy use", error));
	}
}
