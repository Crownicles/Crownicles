import Player from "../database/game/models/Player";
import { Materials } from "../database/game/models/Material";
import { HomePlantStorages } from "../database/game/models/HomePlantStorage";
import { PlayerPlantSlots } from "../database/game/models/PlayerPlantSlot";
import {
	Guilds, Guild
} from "../database/game/models/Guild";
import {
	CookingRecipe, CookingRecipeId
} from "../../../../Lib/src/types/CookingRecipe";
import { MaterialType } from "../../../../Lib/src/types/MaterialType";
import { MaterialRarity } from "../../../../Lib/src/types/MaterialRarity";
import { MaterialDataController } from "../../data/Material";
import { CookingRecipeDataController } from "../../data/CookingRecipeData";
import { Constants } from "../../../../Lib/src/constants/Constants";
import {
	PetEntities, PetEntity
} from "../database/game/models/PetEntity";
import { PetDataController } from "../../data/Pet";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { GuildDomainConstants } from "../../../../Lib/src/constants/GuildDomainConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { getFoodIndexOf } from "../utils/FoodUtils";
import {
	getCookingGrade,
	CookingGradeDefinition,
	PLANT_COOKING_XP,
	MATERIAL_RARITY_COOKING_XP,
	CookingXpConstants,
	FAILURE_RATE_PER_EXTRA_LEVEL,
	NO_XP_LEVEL_THRESHOLD,
	MASTER_CHEF_BADGE_COOKING_LEVEL,
	CookingOutputType,
	SECRET_RECIPE_PLACEHOLDER,
	SLOT_CONFIGS,
	RecipeType,
	TIME_POTION_WEEKLY_CRAFT_LIMIT,
	SPECIALTY_SLOT_INDEX,
	hasUnlockedCookingSpecialties,
	getCookingSpecialtiesLimit,
	isRecipeEligibleForSlot
} from "../../../../Lib/src/constants/CookingConstants";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { PlayerCookingRecipe } from "../database/game/models/PlayerCookingRecipe";
import { PlayerCookingSpecialty } from "../database/game/models/PlayerCookingSpecialty";
import {
	getUniqueRecipesForSlots,
	isRecipeSecret
} from "./CookingSlotRotation";
import {
	CookingSlotData, RecipeSlotData, PinnedRecipeInfo, RecipeIngredients, RecipeDisplayInfo, CookingSpecialtyInfo
} from "../../../../Lib/src/types/CookingTypes";
import {
	FurnaceDraw, getFurnaceDraw, rememberFurnaceDraw
} from "./LitFurnaces";
import { RecipeDiscoveryService } from "./RecipeDiscoveryService";
import { PlayerBadgesManager } from "../database/game/models/PlayerBadges";
import { Badge } from "../../../../Lib/src/types/Badge";
import {
	getDayNumber
} from "../../../../Lib/src/utils/TimeUtils";

interface MaterialStock {
	materialId: number;
	quantity: number;
}

interface WoodSelection {
	materialId: number;
	rarity: MaterialRarity;
	needsConfirmation: boolean;
}

export interface CraftResult {
	success: boolean;
	xpGained: number;
	materialSaved: number | undefined;
	levelUp: boolean;
	newLevel?: number;
	newGrade?: string;
	masterChefBadgeEarned: boolean;
	discoveredRecipes: RecipeDisplayInfo[];
	bonusOutput: boolean;
}

interface IngredientStocks {
	plantStorageMap: Map<number, number>;
	materialMap: Map<number, number>;
}

interface RecipeSlotContext extends IngredientStocks {
	furnacePosition: number;
	daySeed: number;
	grade: CookingGradeDefinition;
	guild: Guild | null;

	/** Recipes the player chose to keep at hand (pinned recipe and specialties), never secret */
	keptRecipeIds: ReadonlySet<CookingRecipeId>;

	/** Whether each station hides its recipe, as shown since the furnace was lit. Unset on a new draw. */
	secretStations?: (boolean | undefined)[];

	/** Only set when a time potion recipe is offered */
	timePotionsLeftThisWeek?: number;
}

interface CookingLevelUpResult {
	levelUp: boolean;
	newLevel?: number;
	newGrade?: string;
	masterChefBadgeEarned: boolean;
}

/**
 * Everything needed to inject the player's pinned recipe into the current
 * furnace slots. Grouped into a single domain object to keep the pinned-recipe
 * helpers free of loose primitive arguments.
 */
interface PinnedRecipeInjection {
	slotRecipes: (CookingRecipe | null)[];
	player: Player;
	discoveredIds: string[];
	guild: Guild | null;
	cookingSlots: number;
}

export class CookingService {
	static canStorePetFoodReward(recipe: CookingRecipe, guild: Guild | null): boolean {
		if (recipe.outputType !== CookingOutputType.PET_FOOD) {
			return true;
		}

		if (!guild || !recipe.petFood) {
			return false;
		}

		return !guild.isStorageFullFor(recipe.petFood.type, recipe.petFood.quantity);
	}

	/**
	 * Get wood to consume for furnace, with priority system
	 */
	static async getWoodToConsume(playerId: number): Promise<WoodSelection | null> {
		const playerMaterials = await Materials.getPlayerMaterials(playerId);
		const woodByRarity = CookingService.groupWoodByRarity(playerMaterials);
		return CookingService.selectBestWood(woodByRarity);
	}

	private static groupWoodByRarity(playerMaterials: MaterialStock[]): Map<number, MaterialStock[]> {
		const woodMaterials = MaterialDataController.instance.getMaterialsFromType(MaterialType.WOOD);
		const playerMaterialMap = new Map(playerMaterials.map(m => [m.materialId, m.quantity]));
		const woodByRarity = new Map<number, MaterialStock[]>();

		for (const wood of woodMaterials) {
			const id = parseInt(wood.id, 10);
			const quantity = playerMaterialMap.get(id) ?? 0;
			if (quantity <= 0) {
				continue;
			}
			const existing = woodByRarity.get(wood.rarity) ?? [];
			existing.push({
				materialId: id,
				quantity
			});
			woodByRarity.set(wood.rarity, existing);
		}

		return woodByRarity;
	}

	private static selectBestWood(woodByRarity: Map<number, MaterialStock[]>): WoodSelection | null {
		// Priority: Common (1) -> Uncommon (2) -> Rare (3)
		for (const rarity of [
			MaterialRarity.COMMON,
			MaterialRarity.UNCOMMON,
			MaterialRarity.RARE
		]) {
			const available = woodByRarity.get(rarity);
			if (available && available.length > 0) {
				// Pick the one with the highest stock
				available.sort((a, b) => b.quantity - a.quantity);
				return {
					materialId: available[0].materialId,
					rarity,
					needsConfirmation: rarity !== MaterialRarity.COMMON
				};
			}
		}

		return null;
	}

	/**
	 * The recipes a burning furnace already offered. One that no longer exists leaves its station empty.
	 */
	private static getDrawnRecipes(draw: FurnaceDraw, cookingSlots: number): (CookingRecipe | null)[] {
		return draw.stations.slice(0, cookingSlots)
			.map(station => (station && CookingRecipeDataController.instance.getById(station.recipeId)) ?? null);
	}

	/**
	 * Draw the recipe of each rotating station, the pinned one taking its place among them
	 */
	private static drawRecipes(
		drawFor: Omit<PinnedRecipeInjection, "slotRecipes">,
		daySeed: number,
		specialtyIds: ReadonlySet<CookingRecipeId>
	): (CookingRecipe | null)[] {
		const {
			player, discoveredIds, guild, cookingSlots
		} = drawFor;
		const slotRecipes = getUniqueRecipesForSlots({
			cookingSlots,
			furnacePosition: player.furnacePosition,
			daySeed,
			discoveredRecipeIds: discoveredIds,
			allowPetFoodRecipes: Boolean(guild),
			maxRecipeLevelWithoutPenalty: getCookingGrade(player.cookingLevel).maxRecipeLevelWithoutPenalty
		});
		CookingService.injectPinnedRecipeIfEligible({
			slotRecipes, ...drawFor
		}, specialtyIds);
		return slotRecipes;
	}

	/**
	 * The specialty station offers one specialty at a time: each furnace re-roll moves to the next one
	 */
	private static getOfferedSpecialties(specialties: CookingRecipe[], furnacePosition: number): CookingRecipe[] {
		return specialties.length > 0 ? [specialties[furnacePosition % specialties.length]] : [];
	}

	private static getKeptRecipeIds(player: Player, specialtyIds: ReadonlySet<CookingRecipeId>): ReadonlySet<CookingRecipeId> {
		return new Set([...specialtyIds, ...player.pinnedCookingRecipeId ? [player.pinnedCookingRecipeId] : []]);
	}

	private static buildStations(slotRecipes: (CookingRecipe | null)[], context: RecipeSlotContext): CookingSlotData[] {
		return slotRecipes.map((recipe, slotIndex) => ({
			slotIndex,
			recipe: recipe ? CookingService.buildRecipeSlotData(slotIndex, recipe, context) : null
		}));
	}

	private static rememberStations(keycloakId: string, stations: CookingSlotData[], {
		furnacePosition, daySeed
	}: RecipeSlotContext): void {
		rememberFurnaceDraw(keycloakId, {
			furnacePosition,
			daySeed,
			stations: stations.map(({ recipe }) => recipe && {
				recipeId: recipe.id, isSecret: recipe.isSecret
			})
		});
	}

	/**
	 * Get all slot recipes for the current furnace state. A burning furnace keeps the recipes it offered, whatever changed
	 * meanwhile (day, guild, level, pin), until it is lit again. A craft asks for a refresh, which can offer what it taught.
	 */
	static async getSlotRecipes(params: {
		player: Player;
		homeId: number;
		cookingSlots: number;
		refresh?: boolean;
	}): Promise<CookingSlotData[]> {
		const {
			player, homeId, cookingSlots, refresh
		} = params;
		const lastDraw = getFurnaceDraw(player.keycloakId, player.furnacePosition);
		const keptDraw = refresh ? undefined : lastDraw;
		const discoveredIds = await PlayerCookingRecipe.getDiscoveredRecipeIds(player);
		const daySeed = lastDraw?.daySeed ?? getDayNumber();
		const grade = getCookingGrade(player.cookingLevel);
		const guild = player.guildId ? await Guilds.getById(player.guildId) : null;

		// The specialties have their own station and leave the rotation unchanged, even when it offers one of them
		const specialties = await CookingService.getSpecialties(player, discoveredIds);
		const specialtyIds = new Set(specialties.map(specialty => specialty.id));
		const slotRecipes = keptDraw
			? CookingService.getDrawnRecipes(keptDraw, cookingSlots)
			: CookingService.drawRecipes({
				player, discoveredIds, guild, cookingSlots
			}, daySeed, specialtyIds);
		const offeredSpecialties = CookingService.getOfferedSpecialties(specialties, player.furnacePosition);

		const context: RecipeSlotContext = {
			furnacePosition: player.furnacePosition,
			daySeed,
			grade,
			...await CookingService.loadIngredientStocks(homeId, player.id),
			guild,
			keptRecipeIds: CookingService.getKeptRecipeIds(player, specialtyIds),
			...keptDraw ? { secretStations: keptDraw.stations.map(station => station?.isSecret) } : {},
			timePotionsLeftThisWeek: CookingService.getTimePotionsLeftThisWeek(player, [...slotRecipes, ...offeredSpecialties])
		};

		const stations = CookingService.buildStations(slotRecipes, context);
		if (!keptDraw) {
			CookingService.rememberStations(player.keycloakId, stations, context);
		}

		return [
			...stations,
			...offeredSpecialties.map(recipe => ({
				slotIndex: SPECIALTY_SLOT_INDEX,
				recipe: CookingService.buildRecipeSlotData(SPECIALTY_SLOT_INDEX, recipe, context)
			}))
		];
	}

	/**
	 * Load the player's plants (home storage and carried) and materials once, so every recipe
	 * of a menu is checked against the same stocks without N+1 queries
	 */
	private static async loadIngredientStocks(homeId: number, playerId: number): Promise<IngredientStocks> {
		const playerMaterials = await Materials.getPlayerMaterials(playerId);
		return {
			plantStorageMap: await CookingService.buildPlantAvailabilityMap(homeId, playerId),
			materialMap: new Map(playerMaterials.map(m => [m.materialId, m.quantity]))
		};
	}

	static isTimePotionRecipe(recipe: CookingRecipe): boolean {
		return recipe.recipeType === RecipeType.POTION_TIME_SPEEDUP;
	}

	/**
	 * Time potions the player can still cook this week, or undefined when none of the given recipes brews one
	 */
	static getTimePotionsLeftThisWeek(player: Player, recipes: (CookingRecipe | null)[]): number | undefined {
		return recipes.some(recipe => recipe && CookingService.isTimePotionRecipe(recipe))
			? Math.max(0, TIME_POTION_WEEKLY_CRAFT_LIMIT - player.timePotionsCookedThisWeek)
			: undefined;
	}

	/**
	 * Build the map of plants available for cooking, combining the home plant storage
	 * (chest) with the plants the player carries in their inventory plant slots.
	 * Cooking consumes from both, so availability must account for both.
	 */
	private static async buildPlantAvailabilityMap(homeId: number, playerId: number): Promise<Map<number, number>> {
		const allPlantStorages = await HomePlantStorages.getOfHome(homeId);
		const plantAvailability = new Map<number, number>(allPlantStorages.map(s => [s.plantId, s.quantity]));

		const carriedPlants = await PlayerPlantSlots.getCarriedPlantCounts(playerId);
		for (const [plantId, count] of carriedPlants) {
			plantAvailability.set(plantId, (plantAvailability.get(plantId) ?? 0) + count);
		}

		return plantAvailability;
	}

	/**
	 * Build the per-ingredient availability lists (plants + materials) for a recipe
	 * and whether the player owns every required ingredient. Shared by the slot menu
	 * and the pinned-recipe info so both stay consistent.
	 */
	private static buildIngredientAvailability(
		recipe: CookingRecipe,
		plantStorageMap: Map<number, number>,
		materialMap: Map<number, number>
	): {
		ingredients: RecipeIngredients; hasIngredients: boolean;
	} {
		const plants = recipe.plants.map(p => ({
			plantId: p.plantId,
			quantity: p.quantity,
			playerHas: plantStorageMap.get(p.plantId) ?? 0
		}));

		const materials = recipe.materials.map(m => ({
			materialId: m.materialId,
			quantity: m.quantity,
			playerHas: materialMap.get(m.materialId) ?? 0
		}));

		const hasIngredients = plants.every(p => p.playerHas >= p.quantity)
			&& materials.every(m => m.playerHas >= m.quantity);

		return {
			ingredients: {
				plants,
				materials
			},
			hasIngredients
		};
	}

	/**
	 * Whether the recipe output is hidden on this slot. The recipes the player chose to keep are never secret.
	 */
	private static isSecretOnSlot(slotIndex: number, recipe: CookingRecipe, context: RecipeSlotContext): boolean {
		return !context.keptRecipeIds.has(recipe.id) && (context.secretStations?.[slotIndex] ?? isRecipeSecret({
			slotIndex,
			furnacePosition: context.furnacePosition,
			daySeed: context.daySeed,
			secretRate: context.grade.secretRecipeRate
		}));
	}

	/**
	 * The time potions left this week, only for time potion recipes
	 */
	private static getTimePotionsLeft(recipe: CookingRecipe, context: RecipeSlotContext): Pick<RecipeSlotData, "timePotionsLeftThisWeek"> {
		return CookingService.isTimePotionRecipe(recipe) && context.timePotionsLeftThisWeek !== undefined
			? { timePotionsLeftThisWeek: context.timePotionsLeftThisWeek }
			: {};
	}

	private static buildRecipeSlotData(
		slotIndex: number,
		recipe: CookingRecipe,
		context: RecipeSlotContext
	): RecipeSlotData {
		const secret = CookingService.isSecretOnSlot(slotIndex, recipe, context);
		const {
			ingredients, hasIngredients
		} = CookingService.buildIngredientAvailability(recipe, context.plantStorageMap, context.materialMap);
		const canCraftOutput = recipe.outputType !== CookingOutputType.PET_FOOD || Boolean(context.guild);
		const timePotionsLeft = CookingService.getTimePotionsLeft(recipe, context);

		const {
			id, level, outputType, recipeType
		} = recipe;

		return {
			id,
			level,
			outputType,
			recipeType,
			isSecret: secret,
			outputDescription: secret ? SECRET_RECIPE_PLACEHOLDER : id,
			petFoodType: recipe.petFood?.type,
			ingredients,
			canCraft: hasIngredients && canCraftOutput && timePotionsLeft.timePotionsLeftThisWeek !== 0,
			...timePotionsLeft
		};
	}

	/**
	 * Calculate cooking XP for a recipe
	 */
	static calculateCookingXp(recipe: CookingRecipe): number {
		let plantXp = 0;
		for (const plant of recipe.plants) {
			plantXp += (PLANT_COOKING_XP[plant.plantId] ?? 0) * plant.quantity;
		}

		let materialXp = 0;
		for (const mat of recipe.materials) {
			const matData = MaterialDataController.instance.getById(mat.materialId.toString());
			if (matData) {
				materialXp += (MATERIAL_RARITY_COOKING_XP[matData.rarity] ?? 0) * mat.quantity;
			}
		}

		return Math.round(
			plantXp * CookingXpConstants.PLANT_WEIGHT + materialXp * CookingXpConstants.MATERIAL_WEIGHT
		);
	}

	/**
	 * Calculate failure XP (fixed amount per recipe level)
	 */
	static calculateFailureXp(recipeLevel: number): number {
		return CookingXpConstants.FAILURE_XP_PER_LEVEL * recipeLevel;
	}

	/**
	 * Calculate effective failure rate based on grade and recipe level
	 */
	static getFailureRate(grade: CookingGradeDefinition, recipeLevel: number): number {
		if (recipeLevel <= grade.maxRecipeLevelWithoutPenalty) {
			return grade.failureRate;
		}
		const levelDiff = recipeLevel - grade.maxRecipeLevelWithoutPenalty;
		return grade.failureRate + FAILURE_RATE_PER_EXTRA_LEVEL * levelDiff;
	}

	/**
	 * Get XP needed for a cooking level
	 */
	static getXpNeededForLevel(level: number): number {
		return Math.round(
			Constants.XP.BASE_VALUE * Math.pow(Constants.XP.COEFFICIENT, level + 1)
		) - Constants.XP.MINUS;
	}

	/**
	 * Add cooking XP to player, handle level up
	 */
	static async addCookingXp(params: {
		player: Player;
		xp: number;
	}): Promise<CookingLevelUpResult> {
		const {
			player, xp
		} = params;
		player.cookingExperience += xp;

		let levelUp = false;
		let newLevel: number | undefined;
		let newGrade: string | undefined;
		const initialGrade = getCookingGrade(player.cookingLevel).id;

		while (player.cookingExperience >= CookingService.getXpNeededForLevel(player.cookingLevel)) {
			player.cookingExperience -= CookingService.getXpNeededForLevel(player.cookingLevel);
			player.cookingLevel++;
			levelUp = true;
			newLevel = player.cookingLevel;
		}

		const finalGrade = getCookingGrade(player.cookingLevel).id;
		if (finalGrade !== initialGrade) {
			newGrade = finalGrade;
		}

		await player.save();

		// Also checked without level up so players already past the threshold get the badge on their next craft
		const masterChefBadgeEarned = player.cookingLevel >= MASTER_CHEF_BADGE_COOKING_LEVEL
			&& await PlayerBadgesManager.addBadge(player.id, Badge.MASTER_CHEF);

		return {
			levelUp,
			newLevel,
			newGrade,
			masterChefBadgeEarned
		};
	}

	/**
	 * Consume the plants required by a recipe. Plants are drawn from the home plant
	 * storage (chest) first, then from the plants the player carries in their inventory
	 * plant slots for any remaining quantity.
	 */
	private static async consumeRecipePlants(homeId: number, playerId: number, plants: CookingRecipe["plants"]): Promise<void> {
		for (const plant of plants) {
			let remaining = plant.quantity;

			const storage = await HomePlantStorages.getForPlant(homeId, plant.plantId);
			if (storage && storage.quantity > 0) {
				const fromStorage = Math.min(storage.quantity, remaining);
				storage.quantity -= fromStorage;
				await storage.save();
				remaining -= fromStorage;
			}

			if (remaining > 0) {
				await PlayerPlantSlots.consumeCarriedPlants(playerId, plant.plantId, remaining);
			}
		}
	}

	/**
	 * Execute a craft: consume ingredients, calculate result, give XP
	 */
	static async executeCraft(params: {
		player: Player;
		recipe: CookingRecipe;
		homeId: number;
		response: CrowniclesPacket[];
	}): Promise<CraftResult> {
		const {
			player, recipe, homeId
		} = params;
		const grade = getCookingGrade(player.cookingLevel);

		// Consume plants: draw from the home plant storage first, then from the carried plant slots
		await CookingService.consumeRecipePlants(homeId, player.id, recipe.plants);

		// Consume materials (with possible material save buff)
		const materialSaved = await CookingService.consumeMaterialsWithSaveBuff({
			playerId: player.id,
			materials: recipe.materials,
			materialSaveChance: grade.materialSaveChance
		});

		// Calculate result and XP
		const success = !RandomUtils.crowniclesRandom.bool(Math.min(CookingService.getFailureRate(grade, recipe.level), 1));
		const bonusOutput = success && grade.bonusOutputChance > 0
			&& RandomUtils.crowniclesRandom.realZeroToOneInclusive() < grade.bonusOutputChance;
		const baseXp = CookingService.computeCraftXp({
			success, recipe, grade
		});
		const xp = bonusOutput ? baseXp * 2 : baseXp;
		const levelResult = await CookingService.addCookingXp({
			player, xp
		});

		// Discover cooking-level recipes on level up
		const discoveredRecipes = levelResult.levelUp
			? await RecipeDiscoveryService.discoverCookingLevelRecipes(player, params.response)
			: [];

		return {
			success,
			xpGained: xp,
			materialSaved,
			...levelResult,
			discoveredRecipes,
			bonusOutput
		};
	}

	private static async consumeMaterialsWithSaveBuff(params: {
		playerId: number;
		materials: CookingRecipe["materials"];
		materialSaveChance: number;
	}): Promise<number | undefined> {
		const {
			playerId, materials, materialSaveChance
		} = params;
		let materialSaved: number | undefined;
		const materialsToConsume = [...materials];
		const shouldSaveMaterial = materialSaveChance > 0 && materialsToConsume.length > 0 && RandomUtils.crowniclesRandom.bool(materialSaveChance);

		if (shouldSaveMaterial) {
			const savedIndex = RandomUtils.crowniclesRandom.integer(0, materialsToConsume.length - 1);
			materialSaved = materialsToConsume[savedIndex].materialId;
			materialsToConsume.splice(savedIndex, 1);
		}

		if (materialsToConsume.length > 0) {
			await Materials.consumeMaterials(playerId, materialsToConsume);
		}

		return materialSaved;
	}

	private static computeCraftXp(params: {
		success: boolean;
		recipe: CookingRecipe;
		grade: CookingGradeDefinition;
	}): number {
		const {
			success, recipe, grade
		} = params;
		const levelDiff = recipe.level - grade.maxRecipeLevelWithoutPenalty;
		if (levelDiff >= NO_XP_LEVEL_THRESHOLD) {
			return 0;
		}
		return success
			? CookingService.calculateCookingXp(recipe)
			: CookingService.calculateFailureXp(recipe.level);
	}

	/**
	 * Get available food space in guild for a given food type
	 */
	static getAvailableFoodSpace(guild: Guild, foodType: string): number {
		const foodIndex = getFoodIndexOf(foodType);
		const max = GuildDomainConstants.getFoodCaps(guild.pantryLevel)[foodIndex];
		const current = guild.getDataValue(foodType) as number;
		return Math.max(0, max - current);
	}

	/**
	 * Check if the player's pet is hungry and can eat the given food type
	 */
	static async getHungryCompatiblePet(player: Player, foodType: string): Promise<PetEntity | null> {
		if (!player.petId) {
			return null;
		}

		const petEntity = await PetEntities.getById(player.petId);
		if (!petEntity) {
			return null;
		}

		const petModel = PetDataController.instance.getById(petEntity.typeId);
		if (!petModel || !petEntity.canBeFed(petModel, foodType)) {
			return null;
		}

		return petEntity;
	}

	/**
	 * Feed the player's pet from surplus cooking food
	 */
	static async feedPetFromSurplus(player: Player, petEntity: PetEntity, foodType: string, response: CrowniclesPacket[]): Promise<void> {
		const foodIndex = getFoodIndexOf(foodType);
		petEntity.hungrySince = new Date();
		await petEntity.changeLovePoints({
			response,
			player,
			amount: PetConstants.PET_FOOD_LOVE_POINTS_AMOUNT[foodIndex],
			reason: NumberChangeReason.PET_FEED
		});
		await petEntity.save();
	}

	/**
	 * Get the material to return when recycling surplus pet food.
	 * Returns the first material from the recipe's ingredient list.
	 */
	static getSurplusRecycleMaterial(recipe: CookingRecipe): number | undefined {
		if (recipe.materials.length === 0) {
			return undefined;
		}
		return recipe.materials[0].materialId;
	}

	private static isKnownRecipe(recipe: CookingRecipe, discoveredIds: string[]): boolean {
		return recipe.discoveredByDefault || discoveredIds.includes(recipe.id);
	}

	/**
	 * Resolve the player's pinned recipe, or null when there is no pin or it is
	 * not currently eligible (unknown, undiscovered, or pet food without a guild).
	 */
	private static getEligiblePinnedRecipe({
		player, discoveredIds, guild
	}: PinnedRecipeInjection): CookingRecipe | null {
		if (!player.pinnedCookingRecipeId) {
			return null;
		}
		const pinnedRecipe = CookingRecipeDataController.instance.getById(player.pinnedCookingRecipeId);
		if (!pinnedRecipe) {
			return null;
		}
		const isDiscovered = CookingService.isKnownRecipe(pinnedRecipe, discoveredIds);
		const isPetFoodAllowed = pinnedRecipe.outputType !== CookingOutputType.PET_FOOD || Boolean(guild);
		return isDiscovered && isPetFoodAllowed ? pinnedRecipe : null;
	}

	/**
	 * Anchor the pinned recipe to a deterministic slot so its position stays
	 * stable across furnace re-rolls. When the rotation already placed the recipe
	 * in another slot, the two slots are swapped instead of overwriting the anchor:
	 * the pinned recipe reaches its stable anchor slot while the recipe it displaces
	 * keeps a slot rather than vanishing and leaving an empty station. The recipe
	 * never appears twice. No-op when no available slot can host the recipe.
	 */
	private static anchorPinnedRecipe({
		slotRecipes, cookingSlots
	}: PinnedRecipeInjection, pinnedRecipe: CookingRecipe): void {
		const anchorSlotIndex = SLOT_CONFIGS.findIndex((_config, idx) =>
			idx < cookingSlots && isRecipeEligibleForSlot(pinnedRecipe, idx));
		if (anchorSlotIndex === -1) {
			return;
		}

		const naturalSlotIndex = slotRecipes.findIndex(recipe => recipe?.id === pinnedRecipe.id);

		// Already sitting in its anchor slot: nothing to move.
		if (naturalSlotIndex === anchorSlotIndex) {
			return;
		}

		// Present elsewhere: swap so the displaced recipe keeps a slot instead of vanishing.
		if (naturalSlotIndex !== -1) {
			slotRecipes[naturalSlotIndex] = slotRecipes[anchorSlotIndex];
		}
		slotRecipes[anchorSlotIndex] = pinnedRecipe;
	}

	/**
	 * Inject the player's pinned recipe into slot recipes if it is eligible for at least one slot.
	 * A pinned recipe that is also a specialty is already offered on the specialty station.
	 */
	private static injectPinnedRecipeIfEligible(injection: PinnedRecipeInjection, specialtyIds: ReadonlySet<CookingRecipeId>): void {
		const pinnedRecipe = CookingService.getEligiblePinnedRecipe(injection);
		if (!pinnedRecipe || specialtyIds.has(pinnedRecipe.id)) {
			return;
		}
		CookingService.anchorPinnedRecipe(injection, pinnedRecipe);
	}

	/**
	 * Specialties of the player, up to the limit of their cooking level. A specialty whose recipe no longer exists
	 * or is no longer known by the player is deleted, so it no longer counts towards the limit.
	 * Sorted by level, so the specialty station cycles through them in the same order.
	 */
	static async getSpecialties(player: Player, discoveredIds: string[]): Promise<CookingRecipe[]> {
		if (!hasUnlockedCookingSpecialties(player.cookingLevel)) {
			return [];
		}
		const specialties: CookingRecipe[] = [];
		for (const { recipeId } of await PlayerCookingSpecialty.getOfPlayer(player.id)) {
			const recipe = CookingRecipeDataController.instance.getById(recipeId);
			if (recipe && CookingService.isKnownRecipe(recipe, discoveredIds)) {
				specialties.push(recipe);
			}
			else {
				await PlayerCookingSpecialty.destroy({
					where: {
						playerId: player.id,
						recipeId
					}
				});
			}
		}
		return specialties
			.sort((a, b) => a.level - b.level || a.id.localeCompare(b.id))
			.slice(0, getCookingSpecialtiesLimit(player.cookingLevel));
	}

	/**
	 * Build the specialties of the player with whether each one can be cooked right now
	 */
	static async getSpecialtiesInfo(params: {
		player: Player;
		homeId: number;
		guild: Guild | null;
	}): Promise<CookingSpecialtyInfo[]> {
		const {
			player, homeId, guild
		} = params;
		if (!hasUnlockedCookingSpecialties(player.cookingLevel)) {
			return [];
		}
		const specialties = await CookingService.getSpecialties(player, await PlayerCookingRecipe.getDiscoveredRecipeIds(player));
		if (specialties.length === 0) {
			return [];
		}

		const {
			plantStorageMap, materialMap
		} = await CookingService.loadIngredientStocks(homeId, player.id);
		const timePotionsLeftThisWeek = CookingService.getTimePotionsLeftThisWeek(player, specialties);

		return specialties.map(recipe => {
			const { hasIngredients } = CookingService.buildIngredientAvailability(recipe, plantStorageMap, materialMap);
			const timeLimitReached = CookingService.isTimePotionRecipe(recipe) && timePotionsLeftThisWeek === 0;
			return {
				recipeId: recipe.id,
				level: recipe.level,
				recipeType: recipe.recipeType,
				canCraft: hasIngredients && CookingService.canStorePetFoodReward(recipe, guild) && !timeLimitReached
			};
		});
	}

	/**
	 * Build pinned recipe info with current ingredient availability
	 */
	static async getPinnedRecipeInfo(params: {
		player: Player;
		homeId: number;
		recipeId: string;
		guild?: Guild | null;
	}): Promise<PinnedRecipeInfo | null> {
		const recipe = CookingRecipeDataController.instance.getById(params.recipeId);
		if (!recipe) {
			return null;
		}

		const {
			plantStorageMap, materialMap
		} = await CookingService.loadIngredientStocks(params.homeId, params.player.id);

		const {
			ingredients, hasIngredients
		} = CookingService.buildIngredientAvailability(recipe, plantStorageMap, materialMap);
		const canCraftOutput = CookingService.canStorePetFoodReward(recipe, params.guild ?? null);

		return {
			recipeId: recipe.id,
			level: recipe.level,
			recipeType: recipe.recipeType,
			outputType: recipe.outputType,
			ingredients,
			canCraft: hasIngredients && canCraftOutput
		};
	}
}
