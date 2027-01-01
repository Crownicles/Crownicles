import { Player } from "../database/game/models/Player";
import { City } from "../../data/City";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ShopItemType } from "../../../../Lib/src/constants/LogsConstants";
import {
	OnShopCloseCallback, ShopInformations, ShopUtils
} from "../utils/ShopUtils";
import {
	ShopConstants, ShopCurrency
} from "../../../../Lib/src/constants/ShopConstants";
import {
	BuyCallbackResult,
	CommandShopNoGardenForRemoteHarvestTalisman,
	ShopCategory
} from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	calculateGemsToMoneyRatio,
	getAThousandPointsShopItem,
	getMoneyShopItem,
	getValuableItemShopItem
} from "../utils/MissionShopItems";
import {
	getDailyPotionShopItem,
	getGeneralShopData,
	getRandomItemShopItem
} from "../utils/GeneralShopItems";
import {
	getBadgeShopItem, getMarketAnalysisShopItem
} from "../utils/StockExchangeShopItems";
import {
	getPlantSlotExtensionShopItem, getSlotExtensionShopItem
} from "../utils/TannerShopItems";
import { crowniclesInstance } from "../../app";
import { toItemWithDetails } from "../utils/ItemUtils";
import { PlayerTalismansManager } from "../database/game/models/PlayerTalismans";
import {
	PlantConstants, PlantType
} from "../../../../Lib/src/constants/PlantConstants";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { MissionsController } from "../missions/MissionsController";
import { CITY_NPC_VARIANTS } from "../missions/interfaces/visitCityNpc";
import {
	Material, MaterialDataController
} from "../../data/Material";
import { MaterialRarity } from "../../../../Lib/src/types/MaterialRarity";
import { MaterialType } from "../../../../Lib/src/types/MaterialType";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import {
	applyMaterialLoot, updateCollectMaterialsMission
} from "../utils/MaterialLootUtils";
import { getVeterinarianShopItem } from "../utils/VeterinarianShopItems";
import {
	getApothecaryShopItems, getRemainingApothecaryRemedies
} from "../utils/ApothecaryShopItems";
import { getApothecaryCustomerRank } from "../../../../Lib/src/utils/ApothecaryUtils";
import {
	getMissionSkipShopItem, getQuestMasterBadgeShopItem
} from "../utils/MissionManagerShopItems";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { hasRoomForPlants } from "../utils/PlantDeliveryUtils";
import { MissionSlots } from "../database/game/models/MissionSlot";
import { pickMaterialDistribution } from "./MaterialLootGenerator";
import { GardenConstants } from "../../../../Lib/src/constants/GardenConstants";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { CITY_SERVICES } from "../../../../Lib/src/constants/CityServiceConstants";
import { Homes } from "../database/game/models/Home";
import { getWeeklyPlantShopItems } from "../utils/HerbalistShopItems";

/**
 * Cached materials by type and rarity (constant after data loading, computed once per key)
 */
const materialsByTypeAndRarityCache = new Map<string, Material[]>();

function buildMaterialCacheKey(type: MaterialType, rarity: MaterialRarity): string {
	return `${type}_${rarity}`;
}

function getMaterialsByTypeAndRarity(type: MaterialType, rarity: MaterialRarity): Material[] {
	const key = buildMaterialCacheKey(type, rarity);
	let materials = materialsByTypeAndRarityCache.get(key);
	if (!materials) {
		materials = MaterialDataController.instance.getMaterialsFromType(type).filter(m => m.rarity === rarity);
		materialsByTypeAndRarityCache.set(key, materials);
	}
	return materials;
}

/**
 * Logger binding for the classical (money-based) city shops. Returns undefined
 * when the Core instance is not yet ready (e.g. during boot), mirroring the
 * optional `logger` contract of {@link ShopInformations}.
 */
function classicalShopLogger(): ShopInformations["logger"] {
	return crowniclesInstance?.logsDatabase.logClassicalShopBuyout.bind(crowniclesInstance?.logsDatabase);
}

/**
 * Logger binding for the mission/gem-based city shops (royal market services).
 */
function missionShopLogger(): ShopInformations["logger"] {
	return crowniclesInstance?.logsDatabase.logMissionShopBuyout.bind(crowniclesInstance?.logsDatabase);
}

/**
 * Parameters for handleCityShopReaction
 */
export interface CityShopReactionParams {
	player: Player;
	city: City;
	shopId: string;
	context: PacketContext;
	response: CrowniclesPacket[];

	/*
	 * Called when the city shop is closed by the player or expires
	 * without any purchase. Used by the city flow to re-open the main
	 * city menu so the close button returns to the city instead of
	 * dismissing the UI (#4268).
	 */
	onClose: OnShopCloseCallback;
}

/**
 * Shared context passed to every city shop opener. Bundles the player
 * state, city, MQTT context, response buffer and the "back to city"
 * callback so each opener has a single argument (#4268).
 */
interface CityShopOpenerContext {
	player: Player;
	city: City;
	shopId: string;
	context: PacketContext;
	response: CrowniclesPacket[];
	onClose: OnShopCloseCallback;
}

const CITY_SHOP_TYPES = [
	"royalMarket",
	"generalShop",
	"stockExchange",
	"tanner",
	"herbalist",
	"lumberjack",
	"veterinarian",
	"materialMerchant",
	"apothecary"
] as const;
type CityShopType = typeof CITY_SHOP_TYPES[number];

type CityShopOpener = (ctx: CityShopOpenerContext) => Promise<void>;

const SHOP_HANDLERS: Record<CityShopType, CityShopOpener> = {
	royalMarket: openRoyalMarket,
	generalShop: openGeneralShop,
	stockExchange: openStockExchange,
	tanner: openTanner,
	herbalist: openHerbalist,
	lumberjack: openLumberjack,
	veterinarian: openVeterinarian,
	materialMerchant: openMaterialMerchant,
	apothecary: openApothecary
};

function isCityShopType(shopId: string): shopId is CityShopType {
	return (CITY_SHOP_TYPES as readonly string[]).includes(shopId);
}

export async function handleCityShopReaction(params: CityShopReactionParams): Promise<void> {
	const {
		player, city, shopId, context, response, onClose
	} = params;
	if (!city.shops?.includes(shopId)) {
		CrowniclesLogger.warn(`Player tried to access unknown shop ${shopId} in city ${city.id}`);
		return;
	}

	if (!isCityShopType(shopId)) {
		CrowniclesLogger.error(`Unhandled city shop ${shopId}`);
		return;
	}
	await SHOP_HANDLERS[shopId]({
		player, city, shopId, context, response, onClose
	});

	await MissionsController.update(player, response, {
		missionId: "visitCityNpc",
		params: { npc: CITY_NPC_VARIANTS[shopId] }
	});
}

/**
 * Per-shop emptiness predicates. A shop is considered empty when it has nothing
 * to offer to the given player — currently only the tanner is dynamic (inventory
 * and plant slot extensions can both be fully bought out); other shops are never
 * empty and therefore have no entry here.
 */
const SHOP_EMPTY_CHECKS: Partial<Record<CityShopType, (player: Player) => Promise<boolean>>> = {
	tanner: async player => {
		const [slotExtension, plantSlotExtension] = await Promise.all([
			getSlotExtensionShopItem(player.id),
			getPlantSlotExtensionShopItem(player.id)
		]);
		return slotExtension === null && plantSlotExtension === null;
	},
	apothecary: async player => await getRemainingApothecaryRemedies(player) === 0
};

async function playerHasUnlockedGarden(playerId: number): Promise<boolean> {
	const home = await Homes.getOfPlayer(playerId);
	const homeLevel = home?.getLevel();
	if (!homeLevel) {
		return false;
	}
	return homeLevel.features.gardenPlots > 0;
}

/**
 * Returns true if the given shop has nothing to offer to the player.
 */
export function isCityShopEmpty(player: Player, shopId: string): Promise<boolean> {
	if (!isCityShopType(shopId)) {
		return Promise.resolve(false);
	}
	const check = SHOP_EMPTY_CHECKS[shopId];
	return check ? check(player) : Promise.resolve(false);
}

interface GemShopOptions {
	player: Player;
	context: PacketContext;
	response: CrowniclesPacket[];
	shopCategories: ShopCategory[];
	cityId?: string;
	shopId?: string;
	additionalShopData?: Record<string, unknown>;
	onClose?: OnShopCloseCallback;
}

/**
 * Open a gem-based shop with gemToMoneyRatio in additional data
 */
async function openGemShop({
	player,
	context,
	response,
	shopCategories,
	cityId,
	shopId,
	additionalShopData,
	onClose
}: GemShopOptions): Promise<void> {
	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: missionShopLogger(),
		cityId,
		shopId,
		additionalShopData: {
			gemToMoneyRatio: calculateGemsToMoneyRatio(),
			thousandPoints: Constants.MISSION_SHOP.THOUSAND_POINTS,
			...additionalShopData
		},
		onClose
	});
}

/**
 * Open the royal market shop for the player (gem exchanges, king's favor and
 * the Maître des quêtes services: mission skip and quest master badge).
 */
export async function openRoyalMarket({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const playerMissionsInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
	const questMasterBadgeShopItem = await getQuestMasterBadgeShopItem(player.id);
	await openGemShop({
		player,
		context,
		response,
		cityId: city.id,
		shopId,
		onClose,
		shopCategories: [
			{
				id: "resources",
				items: [
					getMoneyShopItem(),
					getValuableItemShopItem()
				]
			},
			{
				id: "services",
				items: [getMissionSkipShopItem(playerMissionsInfo.missionSkipsUsedThisWeek)]
			},
			{
				id: "prestige",
				items: [
					getAThousandPointsShopItem(),
					...questMasterBadgeShopItem ? [questMasterBadgeShopItem] : []
				]
			}
		],
		additionalShopData: {
			currency: ShopCurrency.GEM,
			hasMissionToSkip: (await MissionSlots.getOfPlayer(player.id)).some(slot => !slot.isCampaign())
		}
	});
}

/**
 * Open the general shop for the player (daily potion + random equipment)
 */
export async function openGeneralShop({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const {
		potion, remainingPotions
	} = await getGeneralShopData(player.keycloakId);

	const shopCategories: ShopCategory[] = [
		// A city with a scrap dealer would let players buy random equipments just to convert them into more valuable materials
		...city.hasService(CITY_SERVICES.SCRAP_DEALER)
			? []
			: [
				{
					id: "permanentItem",
					items: [getRandomItemShopItem()]
				}
			],
		{
			id: "dailyPotion",
			items: [getDailyPotionShopItem(potion)]
		}
	];

	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		additionalShopData: {
			remainingPotions,
			dailyPotion: toItemWithDetails(player, potion, 0, null)
		},
		onClose
	});
}

/**
 * Open the stock exchange shop for the player (money mouth badge + gem exchange rate info)
 */
export async function openStockExchange({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const badgeShopItem = await getBadgeShopItem(player.id);
	await openGemShop({
		player,
		context,
		response,
		cityId: city.id,
		shopId,
		onClose,
		shopCategories: [
			{
				id: "permanentItem",
				items: badgeShopItem ? [badgeShopItem] : []
			},
			{
				id: "services",
				items: [getMarketAnalysisShopItem()]
			}
		]
	});
}

/**
 * Open the tanner shop for the player (inventory slot extensions + plant slot extensions)
 */
export async function openTanner({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const slotExtensionItem = await getSlotExtensionShopItem(player.id);
	const plantSlotExtensionItem = await getPlantSlotExtensionShopItem(player.id);

	const shopCategories: ShopCategory[] = [];

	if (slotExtensionItem) {
		shopCategories.push({
			id: "slotExtension",
			items: [slotExtensionItem]
		});
	}

	if (plantSlotExtensionItem) {
		shopCategories.push({
			id: "plantSlotExtension",
			items: [plantSlotExtensionItem]
		});
	}

	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		onClose
	});
}

/**
 * Open the herbalist shop for the player (weekly rotating plants + the one-shot
 * "Cœur Sylvestre" talisman that grants remote garden harvest access).
 */
export async function openHerbalist({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const weeklyPlants = PlantConstants.getWeeklyHerbalistPlants();
	const weeklyPlantIds = weeklyPlants.map((plant: PlantType) => plant.id);
	const talismans = await PlayerTalismansManager.getOfPlayer(player.id);

	const shopCategories: ShopCategory[] = [
		{
			id: "weeklyPlants",
			items: await getWeeklyPlantShopItems(player, weeklyPlants)
		}
	];

	// One-shot talisman: appears only if the player does not already own it.
	if (!talismans.hasRemoteHarvestTalisman) {
		shopCategories.push({
			id: "remoteHarvestTalisman",
			items: [
				{
					id: ShopItemType.REMOTE_HARVEST_TALISMAN,
					price: GardenConstants.REMOTE_HARVEST_TALISMAN_PRICE,
					amounts: [1],
					buyCallback: async (buyResponse: CrowniclesPacket[], playerId: number): Promise<BuyCallbackResult> => {
						const hasGarden = await playerHasUnlockedGarden(playerId);
						if (!hasGarden) {
							buyResponse.push(makePacket(CommandShopNoGardenForRemoteHarvestTalisman, {}));
							return { success: false };
						}

						const playerTalismans = await PlayerTalismansManager.getOfPlayer(playerId);
						playerTalismans.hasRemoteHarvestTalisman = true;
						await playerTalismans.save();
						await MissionsController.update(player, buyResponse, { missionId: "haveGardenTalisman" });
						return { success: true };
					}
				}
			]
		});
	}

	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		additionalShopData: {
			weeklyPlants: weeklyPlantIds,
			weeklyPlantsFit: await hasRoomForPlants(player.id, weeklyPlantIds)
		},
		onClose
	});
}

/**
 * Distribute a total quantity randomly among a list of materials.
 */
function pickMaterialsRandomly(materials: Material[], totalQuantity: number): Map<number, number> {
	const distribution = new Map<number, number>();
	for (let i = 0; i < totalQuantity; i++) {
		const picked = RandomUtils.crowniclesRandom.pick(materials);
		const materialId = parseInt(picked.id as string, 10);
		distribution.set(materialId, (distribution.get(materialId) ?? 0) + 1);
	}
	return distribution;
}

/**
 * Give the bought materials to the player: like any other way of obtaining materials, it counts for the collectMaterials mission.
 */
async function grantPurchasedMaterials(player: Player, buyResponse: CrowniclesPacket[], distribution: Map<number, number>): Promise<BuyCallbackResult> {
	const loot = [...distribution].map(([materialId, quantity]) => ({
		materialId,
		quantity
	}));
	await applyMaterialLoot(player.id, loot);
	await updateCollectMaterialsMission(player, buyResponse, loot);
	return {
		success: true,
		materials: Object.fromEntries(loot.map(entry => [String(entry.materialId), entry.quantity]))
	};
}

/**
 * Open the lumberjack shop for the player (wood by rarity with quantity selection)
 */
export async function openLumberjack({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const shopCategories: ShopCategory[] = [
		{
			id: "woodBundles",
			items: [
				{
					id: ShopItemType.WOOD_COMMON_BUNDLE,
					price: ShopConstants.LUMBERJACK_PRICES.COMMON,
					amounts: ShopConstants.LUMBERJACK_AMOUNTS,
					buyCallback: (buyResponse: CrowniclesPacket[], _playerId: number, _context: PacketContext, amount: number): Promise<BuyCallbackResult> =>
						grantPurchasedMaterials(player, buyResponse, pickMaterialsRandomly(getMaterialsByTypeAndRarity(MaterialType.WOOD, MaterialRarity.COMMON), amount))
				},
				{
					id: ShopItemType.WOOD_UNCOMMON_BUNDLE,
					price: ShopConstants.LUMBERJACK_PRICES.UNCOMMON,
					amounts: ShopConstants.LUMBERJACK_AMOUNTS,
					buyCallback: (buyResponse: CrowniclesPacket[], _playerId: number, _context: PacketContext, amount: number): Promise<BuyCallbackResult> =>
						grantPurchasedMaterials(player, buyResponse, pickMaterialsRandomly(getMaterialsByTypeAndRarity(MaterialType.WOOD, MaterialRarity.UNCOMMON), amount))
				}
			]
		}
	];

	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		onClose
	});
}

/**
 * Open the veterinarian shop for the player (pet information + love points boost)
 */
export async function openVeterinarian({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const shopCategories: ShopCategory[] = [
		{
			id: "services",
			items: [getVeterinarianShopItem()]
		}
	];

	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		additionalShopData: {
			currency: ShopCurrency.GEM,
			hasPet: player.petId !== null
		},
		onClose
	});
}

/**
 * Open the apothecary for the player: the cooked remedies, very expensive and a few per week, without limit for the
 * renowned adventurers
 */
export async function openApothecary({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const remainingRemedies = await getRemainingApothecaryRemedies(player);
	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories: [
			{
				id: "remedies",
				items: getApothecaryShopItems(player, city.id)
			}
		],
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		additionalShopData: {
			apothecary: {
				customerRank: getApothecaryCustomerRank(player.level),
				...Number.isFinite(remainingRemedies) ? { remainingRemedies } : {}
			}
		},
		onClose
	});
}

/**
 * Open the material merchant shop for the player (random material packs)
 */
export async function openMaterialMerchant({
	player, city, shopId, context, response, onClose
}: CityShopOpenerContext): Promise<void> {
	const shopCategories: ShopCategory[] = [
		{
			id: "materialPacks",
			items: [
				{
					id: ShopItemType.RANDOM_MATERIAL_PACK,
					price: ShopConstants.MATERIAL_MERCHANT_PRICE_PER_UNIT,
					amounts: ShopConstants.MATERIAL_MERCHANT_AMOUNTS,
					buyCallback: (buyResponse: CrowniclesPacket[], _playerId: number, _context: PacketContext, amount: number): Promise<BuyCallbackResult> =>
						grantPurchasedMaterials(player, buyResponse, pickMaterialDistribution(amount))
				}
			]
		}
	];

	await ShopUtils.createAndSendShopCollector(context, response, {
		shopCategories,
		player,
		logger: classicalShopLogger(),
		cityId: city.id,
		shopId,
		onClose
	});
}
