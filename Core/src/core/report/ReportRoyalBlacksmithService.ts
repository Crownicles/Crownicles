import InventorySlot from "../database/game/models/InventorySlot";
import { Player } from "../database/game/models/Player";
import {
	ItemUpgradeLevel, RoyalBlacksmithConstants
} from "../../../../Lib/src/constants/BlacksmithConstants";
import {
	getMaterialsPurchasePrice, getUpgradePrice
} from "../../../../Lib/src/utils/BlacksmithUtils";
import { ItemRarity } from "../../../../Lib/src/constants/ItemConstants";
import { MaterialRarity } from "../../../../Lib/src/types/MaterialRarity";
import { MainItemDetails } from "../../../../Lib/src/types/MainItemDetails";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { getBlacksmithItemData } from "./ReportBlacksmithService";
import { Material } from "../../data/Material";
import { PlayerTalismansManager } from "../database/game/models/PlayerTalismans";
import { getCurrentVeilStep } from "../quests/VeilTalismanQuest";
import { VeilTalismanConstants } from "../../../../Lib/src/constants/VeilTalismanConstants";

type RoyalBlacksmithData = NonNullable<ReactionCollectorCityData["royalBlacksmith"]>;
type RoyalUpgradeableItem = RoyalBlacksmithData["upgradeableItems"][number];
type RoyalRequiredMaterials = RoyalUpgradeableItem["requiredMaterials"];
type PlayerMaterialMap = Map<number, number>;
type MissingMaterial = {
	rarity: MaterialRarity;
	quantity: number;
};
type RoyalMaterialsResult = {
	requiredMaterials: RoyalRequiredMaterials;
	missingMaterials: MissingMaterial[];
	hasAllMaterials: boolean;
};

/**
 * Inventory inspection result used to pick the right narrative branch.
 */
type InventoryStatus = {
	primaryItemCount: number;
	itemsAtTargetLevel: number;
	hasAnyAtPreviousLevel: boolean;
};

function inspectInventory(playerInventory: InventorySlot[]): InventoryStatus {
	const result: InventoryStatus = {
		primaryItemCount: 0,
		itemsAtTargetLevel: 0,
		hasAnyAtPreviousLevel: false
	};
	const targetLevel = RoyalBlacksmithConstants.TARGET_LEVEL;
	const previousLevel = targetLevel - 1;

	for (const slot of playerInventory) {
		const itemData = getBlacksmithItemData(slot);
		if (!itemData) {
			continue;
		}
		result.primaryItemCount++;
		const level = slot.itemLevel ?? 0;
		if (level === targetLevel) {
			result.itemsAtTargetLevel++;
		}
		else if (level === previousLevel) {
			result.hasAnyAtPreviousLevel = true;
		}
	}

	return result;
}

function buildUpgradeableItems(
	playerInventory: InventorySlot[],
	playerMaterialMap: Map<number, number>,
	player: Player,
	playerGems: number
): RoyalUpgradeableItem[] {
	const upgradeableItems: RoyalUpgradeableItem[] = [];
	const targetLevel = RoyalBlacksmithConstants.TARGET_LEVEL;
	const previousLevel = targetLevel - 1;

	for (const inventorySlot of playerInventory) {
		const itemData = getBlacksmithItemData(inventorySlot);
		if (!itemData) {
			continue;
		}

		const currentLevel = inventorySlot.itemLevel ?? 0;
		if (currentLevel !== previousLevel) {
			continue;
		}

		const requiredMaterialsRaw = itemData.getUpgradeMaterials(targetLevel);
		const {
			requiredMaterials, missingMaterials, hasAllMaterials
		} = computeRoyalMaterials(requiredMaterialsRaw, playerMaterialMap);

		const upgradeCost = getUpgradePrice(targetLevel as ItemUpgradeLevel, itemData.rarity);
		const missingMaterialsCost = getMaterialsPurchasePrice(missingMaterials);
		const gemCost = RoyalBlacksmithConstants.GEM_COST_PER_RARITY[itemData.rarity as ItemRarity];
		const hasEnoughGems = playerGems >= gemCost;
		const canUpgrade = hasAllMaterials && player.money >= upgradeCost && hasEnoughGems;
		const canBuyAndUpgrade = !hasAllMaterials && player.money >= upgradeCost + missingMaterialsCost && hasEnoughGems;

		upgradeableItems.push({
			slot: inventorySlot.slot,
			category: inventorySlot.itemCategory,
			details: inventorySlot.itemWithDetails(player) as MainItemDetails,
			nextDetails: inventorySlot.itemWithDetailsAtLevel(player, targetLevel) as MainItemDetails,
			upgradeCost,
			gemCost,
			itemRarity: itemData.rarity,
			requiredMaterials,
			missingMaterialsCost,
			hasAllMaterials,
			canUpgrade,
			canBuyAndUpgrade
		});
	}

	return upgradeableItems;
}

/**
 * Aggregate the raw royal upgrade materials of an item and compare them against the player's stock.
 * Returns the per-material breakdown, the missing materials (for purchase pricing) and whether
 * the player already owns everything required.
 */
function computeRoyalMaterials(
	requiredMaterialsRaw: Material[],
	playerMaterialMap: PlayerMaterialMap
): RoyalMaterialsResult {
	const materialAggregation = new Map<number, {
		quantity: number; rarity: MaterialRarity;
	}>();
	for (const material of requiredMaterialsRaw) {
		const materialIdNum = parseInt(material.id, 10);
		const existing = materialAggregation.get(materialIdNum);
		if (existing) {
			existing.quantity += 1;
		}
		else {
			materialAggregation.set(materialIdNum, {
				quantity: 1,
				rarity: material.rarity
			});
		}
	}

	const requiredMaterials: RoyalRequiredMaterials = [];
	const missingMaterials: MissingMaterial[] = [];
	let hasAllMaterials = true;

	for (const [
		materialId, {
			quantity, rarity
		}
	] of materialAggregation) {
		const playerQuantity = playerMaterialMap.get(materialId) ?? 0;
		requiredMaterials.push({
			materialId,
			rarity,
			quantity,
			playerQuantity
		});
		if (playerQuantity < quantity) {
			hasAllMaterials = false;
			missingMaterials.push({
				rarity,
				quantity: quantity - playerQuantity
			});
		}
	}

	return {
		requiredMaterials,
		missingMaterials,
		hasAllMaterials
	};
}

/**
 * Offer to set the crystals of the veil talisman, during this step of its quest only
 */
async function buildVeilSettingData(player: Player): Promise<Pick<RoyalBlacksmithData, "veilSetting">> {
	if (getCurrentVeilStep(await PlayerTalismansManager.getOfPlayer(player.id)) !== "royalSetting") {
		return {};
	}
	const price = VeilTalismanConstants.SETTING_PRICE;
	return {
		veilSetting: {
			price, canAfford: player.money >= price
		}
	};
}

/**
 * Build Royal Blacksmith data for the city collector. Only invoked when the
 * city declares the `royalBlacksmith` service. The crystals of the veil talisman
 * are set whatever the status: the quest is open before the level of the upgrades.
 */
export async function buildRoyalBlacksmithData(
	playerInventory: InventorySlot[],
	playerMaterialMap: Map<number, number>,
	player: Player
): Promise<RoyalBlacksmithData> {
	return {
		...await buildRoyalUpgradeData(playerInventory, playerMaterialMap, player),
		...await buildVeilSettingData(player)
	};
}

/**
 * Computes a Core-authoritative status of the upgrades so Discord can render the right
 * narrative without re-deriving eligibility.
 */
async function buildRoyalUpgradeData(
	playerInventory: InventorySlot[],
	playerMaterialMap: Map<number, number>,
	player: Player
): Promise<RoyalBlacksmithData> {
	const missionInfo = await PlayerMissionsInfos.getOfPlayer(player.id);
	const playerGems = missionInfo.gems;
	const playerLevel = player.level;

	// Player too low-level: refuse upfront, no item list needed.
	if (playerLevel < RoyalBlacksmithConstants.MIN_PLAYER_LEVEL) {
		return {
			status: "not_worthy",
			playerLevel,
			requiredPlayerLevel: RoyalBlacksmithConstants.MIN_PLAYER_LEVEL,
			upgradeableItems: [],
			playerMoney: player.money,
			playerGems
		};
	}

	const inventoryStatus = inspectInventory(playerInventory);
	const upgradeableItems = buildUpgradeableItems(playerInventory, playerMaterialMap, player, playerGems);

	// Worthy player but nothing the Royal Blacksmith would touch.
	if (upgradeableItems.length === 0) {
		if (inventoryStatus.primaryItemCount > 0 && inventoryStatus.itemsAtTargetLevel === inventoryStatus.primaryItemCount) {
			return {
				status: "all_maxed",
				playerLevel,
				requiredPlayerLevel: RoyalBlacksmithConstants.MIN_PLAYER_LEVEL,
				upgradeableItems: [],
				playerMoney: player.money,
				playerGems
			};
		}
		return {
			status: "items_too_low",
			playerLevel,
			requiredPlayerLevel: RoyalBlacksmithConstants.MIN_PLAYER_LEVEL,
			upgradeableItems: [],
			playerMoney: player.money,
			playerGems
		};
	}

	return {
		status: "ready",
		playerLevel,
		requiredPlayerLevel: RoyalBlacksmithConstants.MIN_PLAYER_LEVEL,
		upgradeableItems,
		playerMoney: player.money,
		playerGems
	};
}

// Re-export the type for convenience.
export type { RoyalBlacksmithData };
