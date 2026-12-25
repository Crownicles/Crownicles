import InventorySlot from "../database/game/models/InventorySlot";
import {
	Player
} from "../database/game/models/Player";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import {
	City, CityDataController
} from "../../data/City";
import {
	Home, Homes
} from "../database/game/models/Home";
import {
	Apartments
} from "../database/game/models/Apartment";
import { HomeLevel } from "../../../../Lib/src/types/HomeLevel";
import {
	InventoryCapacity, HomeFeatures
} from "../../../../Lib/src/types/HomeFeatures";
import {
	HomeConstants, UpgradeStationLimit
} from "../../../../Lib/src/constants/HomeConstants";
import { RoyalBlacksmithConstants } from "../../../../Lib/src/constants/BlacksmithConstants";
import {
	ItemRarity, ItemCategory
} from "../../../../Lib/src/constants/ItemConstants";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import { MainItemDetails } from "../../../../Lib/src/types/MainItemDetails";
import {
	EnchanterTomorrowData, ReactionCollectorCityData, UpgradeStationData, UpgradeStationItem
} from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { WeaponDataController } from "../../data/Weapon";
import { MapLocationDataController } from "../../data/MapLocation";
import { ArmorDataController } from "../../data/Armor";
import { Material } from "../../data/Material";

import {
	HomeChestSlots
} from "../database/game/models/HomeChestSlot";
import InventoryInfo from "../database/game/models/InventoryInfo";
import { HomePlantStorages } from "../database/game/models/HomePlantStorage";
import { PlayerPlantSlots } from "../database/game/models/PlayerPlantSlot";
import { buildGardenData } from "./ReportGardenService";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { OwnedApartmentSummary } from "../../../../Lib/src/types/ApartmentLocation";
import { Settings } from "../database/game/models/Setting";
import { ClassConstants } from "../../../../Lib/src/constants/ClassConstants";
import { buildDisenchantableItems } from "./ReportBlacksmithService";
import { splitInventorySlots } from "../utils/ItemSlotUtils";

// Re-exports for backward compatibility
export {
	handleInnMealReaction, handleInnRoomReaction
} from "./ReportCityInnService";
export {
	handleEnchantReaction, handleEnchanterDisenchantReaction
} from "./ReportCityEnchanterService";
export {
	handleBuyHomeReaction, handleUpgradeHomeReaction, handleMoveHomeReaction, handleHomeBedReaction
} from "./ReportCityHomeService";
export {
	validateUpgradeItemRequest, handleUpgradeItemReaction, handleBlacksmithUpgradeReaction, handleBlacksmithEnchantmentTransferReaction
} from "./ReportCityBlacksmithService";
export type { UpgradeItemValidationResult } from "./ReportCityBlacksmithService";
export {
	buildScrapDealerData, handleScrapDealerRecycleReaction
} from "./ReportCityScrapDealerService";
export { handleCityShopReaction } from "./ReportCityShopService";
export { isCityShopEmpty } from "./ReportCityShopService";
export type { CityShopReactionParams } from "./ReportCityShopService";
export { handleChestAction } from "./ReportCityChestService";

// Type aliases for commonly used nested types from ReactionCollectorCityData
type EnchanterData = NonNullable<ReactionCollectorCityData["enchanter"]>;
type EnchanterPlayerData = {
	inventory: InventorySlot[];
	player: Player;
};
type HomeData = ReactionCollectorCityData["home"];
type OwnedHomeData = NonNullable<HomeData["owned"]>;
type UpgradeStationRequiredMaterials = UpgradeStationItem["requiredMaterials"];
type UpgradeStationMaterialsResult = {
	requiredMaterials: UpgradeStationRequiredMaterials;
	canUpgrade: boolean;
};
type PlayerMaterialMap = Map<number, number>;
type ChestData = NonNullable<OwnedHomeData["chest"]>;
type ApartmentNotaryData = NonNullable<ReactionCollectorCityData["apartmentNotary"]>;
type HomesCount = {
	cityId: string;
	count: number;
}[];

type ApartmentForSaleData = NonNullable<ApartmentNotaryData["forSale"]>;

function buildOwnedApartmentSummary(
	apartment: Awaited<ReturnType<typeof Apartments.getOfPlayer>>[number],
	player: Player,
	home: Home | null,
	now: Date
): OwnedApartmentSummary | null {
	const apartmentCity = CityDataController.instance.getById(apartment.cityId);
	if (!apartmentCity || apartmentCity.maps.length === 0) {
		CrowniclesLogger.error(`Apartment ${apartment.id} (player ${player.keycloakId}) references unknown or empty city ${apartment.cityId}. Skipping in notary display.`);
		return null;
	}
	const accumulatedRent = apartment.getAccumulatedRent(now);
	const isRented = apartment.isRentedFor(home);
	return {
		apartmentId: apartment.id,
		cityId: apartment.cityId,
		mapLocationId: apartmentCity.maps[0],
		purchasePrice: apartment.purchasePrice,
		accumulatedRent,
		isRented,
		canClaim: isRented && accumulatedRent >= HomeConstants.MIN_RENT_TO_CLAIM
	};
}

function buildForSaleData(price: number, playerMoney: number): ApartmentForSaleData {
	if (playerMoney >= price) {
		return {
			price,
			canAfford: true
		};
	}
	return {
		price,
		canAfford: false,
		missingMoney: price - playerMoney
	};
}

/**
 * Build apartment-notary data: the apartment for sale in this city (if any)
 * and the list of apartments owned by the player across the world (with their
 * current accumulated rent).
 *
 * Apartments referencing a missing/deleted city are skipped with a logged
 * error rather than crashing the city menu.
 */
export async function buildApartmentNotaryData(
	player: Player,
	city: City,
	home: Home | null,
	now: Date
): Promise<ApartmentNotaryData> {
	const ownedApartments = await Apartments.getOfPlayer(player.id);
	const ownsApartmentHere = ownedApartments.some(a => a.cityId === city.id);
	const summaries: OwnedApartmentSummary[] = [];
	for (const apartment of ownedApartments) {
		const summary = buildOwnedApartmentSummary(apartment, player, home, now);
		if (summary !== null) {
			summaries.push(summary);
		}
	}
	const canShowForSale = city.apartmentPrice && !ownsApartmentHere && home;
	return {
		...canShowForSale
			? { forSale: buildForSaleData(city.apartmentPrice, player.money) }
			: {},
		...city.apartmentPrice && !home ? { requiresHomePrice: city.apartmentPrice } : {},
		ownedApartments: summaries
	};
}

/**
 * Build enchanter data for the city reaction collector
 */
export async function buildEnchanterData(
	playerData: EnchanterPlayerData,
	enchantData: {
		enchantment: ItemEnchantment;
		enchantmentId: string;
		isPlayerMage: boolean;
		tomorrow?: EnchanterTomorrowData;
	}
): Promise<EnchanterData> {
	const {
		inventory: playerInventory, player
	} = playerData;
	const {
		enchantment, enchantmentId, isPlayerMage, tomorrow
	} = enchantData;

	const enchantableItems: EnchanterData["enchantableItems"] = [];
	let equipmentCount = 0;
	let unenchantedItemsInOtherSlotCount = 0;

	for (const item of playerInventory) {
		if (item.isPrimaryEquipment()) {
			equipmentCount++;
			if (item.itemEnchantmentId) {
				continue;
			}
			if (item.itemCategory === enchantment.kind.slot) {
				enchantableItems.push({
					category: item.itemCategory,
					slot: item.slot,
					details: item.itemWithDetails(player) as MainItemDetails
				});
			}
			else {
				unenchantedItemsInOtherSlotCount++;
			}
		}
	}

	const playerMissionsInfo = await PlayerMissionsInfos.getOfPlayer(player.id);

	return {
		enchantableItems,
		isInventoryEmpty: equipmentCount === 0,
		disenchantableItems: buildDisenchantableItems(playerInventory, player),
		unenchantedItemsInOtherSlotCount,
		enchantmentId,
		enchantmentCost: enchantment.getEnchantmentCost(isPlayerMage),
		enchantmentType: enchantment.kind.type.id,
		enchantmentSlot: enchantment.kind.slot,
		...tomorrow ? { tomorrow } : {},
		mageReduction: isPlayerMage,
		playerMoney: player.money,
		playerGems: playerMissionsInfo.gems
	};
}

/**
 * Build Mernil's next stop (city and enchantment), or undefined if the next enchanter settings are invalid
 */
async function buildEnchanterTomorrowData(): Promise<EnchanterTomorrowData | undefined> {
	const nextEnchantmentId = await Settings.NEXT_ENCHANTER_ENCHANTMENT_ID.getValue();
	const nextEnchantment = ItemEnchantment.getById(nextEnchantmentId);
	const nextCityId = await Settings.NEXT_ENCHANTER_CITY.getValue();
	const nextCityMapLocationId = CityDataController.instance.getById(nextCityId)?.maps[0];
	const nextCityMapLocation = nextCityMapLocationId === undefined ? undefined : MapLocationDataController.instance.getById(nextCityMapLocationId);
	if (!nextEnchantment || !nextCityMapLocation) {
		CrowniclesLogger.error("Invalid next enchanter setting. Cannot display Mernil's next destination.", {
			nextCityId,
			nextEnchantmentId
		});
		return undefined;
	}

	return {
		cityMapLocationId: nextCityMapLocation.id,
		cityMapTypeId: nextCityMapLocation.type,
		enchantmentId: nextEnchantmentId,
		enchantmentType: nextEnchantment.kind.type.id
	};
}

export async function buildAvailableEnchanterData(
	playerData: EnchanterPlayerData,
	cityId: string
): Promise<EnchanterData | undefined> {
	if (await Settings.ENCHANTER_CITY.getValue() !== cityId) {
		return undefined;
	}

	const enchantmentId = await Settings.ENCHANTER_ENCHANTMENT_ID.getValue();
	const enchantment = ItemEnchantment.getById(enchantmentId);
	if (!enchantment) {
		return undefined;
	}

	return buildEnchanterData(playerData, {
		enchantment,
		enchantmentId,
		isPlayerMage: playerData.player.class === ClassConstants.CLASSES_ID.MYSTIC_MAGE,
		tomorrow: await buildEnchanterTomorrowData()
	});
}

/**
 * Resolve the "owned home" view of the city — either the home itself if it
 * lives in this city, the rented apartment in this city if any, or undefined
 * if the player has neither.
 */
async function resolveOwnedHomeData(params: {
	player: Player;
	playerInventory: InventorySlot[];
	playerMaterialMap: Map<number, number>;
	home: Home | null;
	homeLevel: HomeLevel | null;
	city: City;
}): Promise<HomeData["owned"]> {
	const {
		player, playerInventory, playerMaterialMap, home, homeLevel, city
	} = params;

	if (!home || !homeLevel) {
		return undefined;
	}

	if (home.cityId === city.id) {
		return await buildOwnedHomeData({
			player, playerInventory, playerMaterialMap, home, homeLevel
		});
	}

	const apartment = await Apartments.getOfPlayerInCity(player.id, city.id);
	if (apartment) {
		return await buildRemoteApartmentHomeData({
			player, playerInventory, home, homeLevel
		});
	}

	return undefined;
}

/**
 * Build home data (owned home + manage options) for the city reaction collector
 */
export async function buildHomeData(
	playerData: {
		player: Player; inventory: InventorySlot[]; materialMap: Map<number, number>;
	},
	homeData: {
		home: Home | null; homeLevel: HomeLevel | null;
	},
	city: City
): Promise<HomeData> {
	const {
		player, inventory: playerInventory, materialMap: playerMaterialMap
	} = playerData;
	const {
		home, homeLevel
	} = homeData;

	const owned = await resolveOwnedHomeData({
		player, playerInventory, playerMaterialMap, home, homeLevel, city
	});

	const manage = await buildManageHomeData({
		player, home, homeLevel, city
	});

	const elsewhere = owned ? undefined : buildElsewhereHome(home, homeLevel);

	return {
		...owned ? { owned } : {},
		...manage ? { manage } : {},
		...elsewhere ? { elsewhere } : {}
	};
}

/** The home a player owns in another city, for the cities where no apartment opens it. */
function buildElsewhereHome(home: Home | null, homeLevel: HomeLevel | null): HomeData["elsewhere"] {
	const mapLocationId = home ? CityDataController.instance.getById(home.cityId)?.maps[0] : undefined;
	if (!home || !homeLevel || mapLocationId === undefined) {
		return undefined;
	}
	return {
		mapLocationId,
		level: home.level,
		hasCooking: homeLevel.features.cookingSlots > 0
	};
}

async function buildOwnedHomeData(params: {
	player: Player;
	playerInventory: InventorySlot[];
	playerMaterialMap: Map<number, number>;
	home: Home;
	homeLevel: HomeLevel;
}): Promise<HomeData["owned"]> {
	const {
		player, playerInventory, playerMaterialMap, home, homeLevel
	} = params;
	const upgradeStation = buildUpgradeStationData(playerInventory, playerMaterialMap, homeLevel, player);
	const chest = await buildChestData(home, homeLevel, playerInventory, player);
	const garden = homeLevel.features.gardenPlots > 0
		? await buildGardenData(home, homeLevel, player)
		: undefined;

	return {
		level: home.level,
		cooking: { level: player.cookingLevel },
		features: homeLevel.features,
		upgradeStation,
		chest,
		...garden ? { garden } : {}
	};
}

/**
 * Build owned-home data exposed when the player is in a city where they own an
 * apartment (but not their main home). Provides remote access to the main
 * home's chest and cooking slots, plus a bed regen capped at the apartment
 * lodging level (min of `APARTMENT_BED_LEVEL_CAP` and the home level).
 * Garden and upgrade station are intentionally not exposed remotely.
 */
async function buildRemoteApartmentHomeData(params: {
	player: Player;
	playerInventory: InventorySlot[];
	home: Home;
	homeLevel: HomeLevel;
}): Promise<HomeData["owned"]> {
	const {
		player, playerInventory, home, homeLevel
	} = params;
	const cappedBedLevel = Math.min(HomeConstants.APARTMENT_BED_LEVEL_CAP, home.level);
	const cappedHomeLevel = HomeLevel.getByLevel(cappedBedLevel);
	if (!cappedHomeLevel) {
		CrowniclesLogger.error(`Apartment bed level cap ${cappedBedLevel} resolved to no HomeLevel for player ${player.keycloakId} (home level ${home.level}). Falling back to main home level.`);
	}
	const bedRegenLevel = cappedHomeLevel ?? homeLevel;
	const remoteFeatures: HomeFeatures = {
		// Apartment-specific caps
		gardenPlots: 0,
		gardenEarthQuality: homeLevel.features.gardenEarthQuality,
		gardenPlantStorageCapacity: 0,
		upgradeItemMaximumRarity: ItemRarity.BASIC,
		maxItemUpgradeLevel: 0,

		// Bed regen is capped at the apartment lodging level
		bedHealthRegeneration: bedRegenLevel.features.bedHealthRegeneration,

		// Remote access to the main home's chest + cooking + inventory bonuses
		chestSlots: homeLevel.features.chestSlots,
		cookingSlots: homeLevel.features.cookingSlots,
		inventoryBonus: homeLevel.features.inventoryBonus
	};
	const chest = await buildChestData(home, homeLevel, playerInventory, player);

	return {
		level: home.level,
		cooking: { level: player.cookingLevel },
		isApartment: true,
		features: remoteFeatures,
		chest
	};
}

type ManageEligibility = {
	canBuy?: true;
	canUpgrade?: true;
	canMove?: true;
};

function computeManageEligibility(manageOptions: ManageOptions, playerMoney: number): ManageEligibility {
	const eligibility: ManageEligibility = {};
	if (manageOptions.newPrice !== undefined && playerMoney >= manageOptions.newPrice) {
		eligibility.canBuy = true;
	}
	if (manageOptions.upgrade !== undefined && playerMoney >= manageOptions.upgrade.price) {
		eligibility.canUpgrade = true;
	}
	if (manageOptions.movePrice !== undefined && playerMoney >= manageOptions.movePrice) {
		eligibility.canMove = true;
	}
	return eligibility;
}

async function buildManageHomeData(params: {
	player: Player;
	home: Home | null;
	homeLevel: HomeLevel | null;
	city: City;
}): Promise<HomeData["manage"]> {
	const {
		player, home, homeLevel, city
	} = params;
	const isHomeInCity = Boolean(home && home.cityId === city.id && homeLevel);
	const homesCount = await Homes.getHomesCount();

	const manageOptions = buildManageOptions({
		home, homeLevel, city, player, isHomeInCity, homesCount
	});
	if (manageOptions) {
		return {
			...manageOptions,
			currentMoney: player.money,
			...computeManageEligibility(manageOptions, player.money)
		};
	}

	return homeLevel ? buildNoOptionsReason(isHomeInCity, homeLevel, player) : undefined;
}

interface ManageOptions {
	newPrice?: number;
	upgrade?: {
		price: number;
		oldFeatures: HomeLevel["features"];
		newFeatures: HomeLevel["features"];
	};
	movePrice?: number;
}

interface ExistingHomeManageParams {
	home: Home;
	homeLevel: HomeLevel;
	city: City;
	player: Player;
	isHomeInCity: boolean;
	homesCount: HomesCount;
}

function getUpgradeOption(params: ExistingHomeManageParams): ManageOptions["upgrade"] {
	const {
		homeLevel, player, isHomeInCity, city
	} = params;
	const nextHomeUpgrade = HomeLevel.getNextUpgrade(homeLevel, player.level);
	if (!nextHomeUpgrade || !isHomeInCity) {
		return undefined;
	}
	return {
		price: city.getHomeLevelPrice(nextHomeUpgrade),
		oldFeatures: homeLevel.features,
		newFeatures: nextHomeUpgrade.features
	};
}

function getMovePrice(params: ExistingHomeManageParams): number | undefined {
	const {
		home, city, homesCount
	} = params;
	if (home.cityId === city.id) {
		return undefined;
	}
	return city.getMovePrice(homesCount);
}

function buildExistingHomeOptions(params: ExistingHomeManageParams): ManageOptions | undefined {
	const upgrade = getUpgradeOption(params);
	const movePrice = getMovePrice(params);

	if (!upgrade && !movePrice) {
		return undefined;
	}
	return {
		upgrade,
		movePrice
	};
}

function buildManageOptions(params: {
	home: Home | null;
	homeLevel: HomeLevel | null;
	city: City;
	player: Player;
	isHomeInCity: boolean;
	homesCount: HomesCount;
}): ManageOptions | undefined {
	const {
		home, homeLevel, city, player, isHomeInCity, homesCount
	} = params;

	if (!home) {
		return { newPrice: city.getHomeLevelPrice(HomeLevel.getInitialLevel()) };
	}

	if (!homeLevel) {
		return undefined;
	}

	return buildExistingHomeOptions({
		home, homeLevel, city, player, isHomeInCity, homesCount
	});
}

function buildNoOptionsReason(
	isHomeInCity: boolean,
	homeLevel: HomeLevel,
	player: Player
): HomeData["manage"] {
	if (!isHomeInCity) {
		return undefined;
	}

	const nextLevel = HomeLevel.getNextLevelInfo(homeLevel);
	return {
		currentMoney: player.money,
		isMaxLevel: nextLevel === null,
		requiredPlayerLevelForUpgrade: nextLevel && player.level < nextLevel.requiredPlayerLevel
			? nextLevel.requiredPlayerLevel
			: undefined
	};
}

/** Why the home's station would hand an item back, or null when it can work on it. */
function upgradeStationLimit(itemLevel: number, rarity: number, homeLevel: HomeLevel): UpgradeStationLimit | null {
	if (itemLevel >= RoyalBlacksmithConstants.TARGET_LEVEL) {
		return HomeConstants.UPGRADE_STATION_LIMITS.MAXED;
	}
	if (itemLevel >= homeLevel.features.maxItemUpgradeLevel) {
		return HomeConstants.UPGRADE_STATION_LIMITS.HOME_LEVEL;
	}
	return rarity > homeLevel.features.upgradeItemMaximumRarity ? HomeConstants.UPGRADE_STATION_LIMITS.RARITY : null;
}

/**
 * Build upgrade station data for the home feature in the city collector.
 * Determines which items can be upgraded at home and their material requirements,
 * and which ones the station hands back, with the reason.
 */
export function buildUpgradeStationData(
	playerInventory: InventorySlot[],
	playerMaterialMap: Map<number, number>,
	homeLevel: HomeLevel,
	player: Player
): UpgradeStationData {
	const upgradeableItems: UpgradeStationItem[] = [];
	const beyondReachItems: UpgradeStationData["beyondReachItems"] = [];

	for (const inventorySlot of playerInventory) {
		// Only process weapons and armors with a valid item
		if (!inventorySlot.isPrimaryEquipment()) {
			continue;
		}

		// Get the item data
		const itemData = inventorySlot.isWeapon()
			? WeaponDataController.instance.getById(inventorySlot.itemId)
			: ArmorDataController.instance.getById(inventorySlot.itemId);

		if (!itemData) {
			continue;
		}

		const currentLevel = inventorySlot.itemLevel ?? 0;
		const details = inventorySlot.itemWithDetails(player) as MainItemDetails;
		const limit = upgradeStationLimit(currentLevel, itemData.rarity, homeLevel);
		if (limit) {
			beyondReachItems.push({
				slot: inventorySlot.slot, category: inventorySlot.itemCategory, details, limit
			});
			continue;
		}

		const nextLevel = currentLevel + 1;
		const requiredMaterialsRaw = itemData.getUpgradeMaterials(nextLevel);
		const {
			requiredMaterials, canUpgrade
		} = computeRequiredMaterials(requiredMaterialsRaw, playerMaterialMap);

		upgradeableItems.push({
			slot: inventorySlot.slot,
			category: inventorySlot.itemCategory,
			details,
			nextDetails: inventorySlot.itemWithDetailsAtLevel(player, nextLevel) as MainItemDetails,
			nextLevel,
			requiredMaterials,
			canUpgrade
		});
	}

	return {
		upgradeableItems,
		beyondReachItems,
		maxUpgradeableRarity: homeLevel.features.upgradeItemMaximumRarity,
		maxItemLevel: homeLevel.features.maxItemUpgradeLevel
	};
}

/**
 * Aggregate the raw upgrade materials of an item and compare them against the player's stock.
 * Returns the per-material breakdown and whether the player owns enough of everything.
 */
function computeRequiredMaterials(
	requiredMaterialsRaw: Material[],
	playerMaterialMap: PlayerMaterialMap
): UpgradeStationMaterialsResult {
	// Aggregate materials (same material can appear multiple times)
	const materialAggregation = new Map<number, number>();
	for (const material of requiredMaterialsRaw) {
		const materialIdNum = parseInt(material.id, 10);
		materialAggregation.set(materialIdNum, (materialAggregation.get(materialIdNum) ?? 0) + 1);
	}

	const requiredMaterials: UpgradeStationRequiredMaterials = [];
	let canUpgrade = true;

	for (const [materialId, quantity] of materialAggregation) {
		const playerQuantity = playerMaterialMap.get(materialId) ?? 0;
		requiredMaterials.push({
			materialId,
			quantity,
			playerQuantity
		});
		if (playerQuantity < quantity) {
			canUpgrade = false;
		}
	}

	return {
		requiredMaterials,
		canUpgrade
	};
}

/**
 * Build chest data for the home feature in the city collector.
 * Loads items currently stored in the chest and items that can be deposited from the player's inventory.
 */
export async function buildChestData(
	home: Home,
	homeLevel: HomeLevel,
	playerInventory: InventorySlot[],
	player: Player
): Promise<ChestData> {
	const slotsPerCategory = homeLevel.features.chestSlots;

	// Ensure chest slots exist for the current home level
	await HomeChestSlots.ensureSlotsForLevel(home.id, slotsPerCategory);

	// Load all chest slots
	const allChestSlots = await HomeChestSlots.getOfHome(home.id);

	// Build chest items (non-empty slots)
	const chestItems: ChestData["chestItems"] = allChestSlots
		.filter(slot => slot.itemId !== 0)
		.map(slot => ({
			slot: slot.slot,
			category: slot.itemCategory,
			details: slot.itemWithDetails(player)
		}));

	const {
		standardSlots, remedyPocket
	} = splitInventorySlots(playerInventory);
	const depositableItems: ChestData["depositableItems"] = standardSlots
		.filter(inventorySlot => inventorySlot.itemId !== 0)
		.map(inventorySlot => ({
			slot: inventorySlot.slot,
			category: inventorySlot.itemCategory,
			details: inventorySlot.itemWithDetails(player)
		}));

	// Regular capacity includes equipped slots and the home bonus, never the pocket.
	const inventoryInfo = await InventoryInfo.findOne({ where: { playerId: player.id } });
	const homeBonus = homeLevel.features.inventoryBonus;
	const inventoryCapacity: InventoryCapacity = {
		remedyPocketFree: !remedyPocket,
		weapon: (inventoryInfo ? inventoryInfo.slotLimitForCategory(ItemCategory.WEAPON) : 1) + homeBonus.weapon,
		armor: (inventoryInfo ? inventoryInfo.slotLimitForCategory(ItemCategory.ARMOR) : 1) + homeBonus.armor,
		potion: (inventoryInfo ? inventoryInfo.slotLimitForCategory(ItemCategory.POTION) : 1) + homeBonus.potion,
		object: (inventoryInfo ? inventoryInfo.slotLimitForCategory(ItemCategory.OBJECT) : 1) + homeBonus.object
	};

	// Build plant data if garden is available
	const hasGarden = homeLevel.features.gardenPlots > 0;
	let plantStorage: ChestData["plantStorage"];
	let playerPlantSlots: ChestData["playerPlantSlots"];
	let plantMaxCapacity: ChestData["plantMaxCapacity"];

	if (hasGarden) {
		const homeStorage = await HomePlantStorages.getOfHome(home.id);

		// Ensure player plant slots are initialized before reading them
		const desiredPlantSlots = inventoryInfo ? inventoryInfo.plantSlots : 1;
		await PlayerPlantSlots.ensureSlotsForCount(player.id, desiredPlantSlots);

		const plantSlots = await PlayerPlantSlots.getPlantSlots(player.id);
		plantMaxCapacity = homeLevel.features.gardenPlantStorageCapacity;

		plantStorage = homeStorage
			.filter(s => s.quantity > 0)
			.map(s => ({
				plantId: s.plantId,
				quantity: s.quantity,
				maxCapacity: plantMaxCapacity!
			}));

		playerPlantSlots = plantSlots.map(s => ({
			slot: s.slot,
			plantId: s.plantId
		}));
	}

	return {
		chestItems,
		depositableItems,
		slotsPerCategory,
		inventoryCapacity,
		plantStorage,
		playerPlantSlots,
		plantMaxCapacity
	};
}

