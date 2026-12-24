import InventorySlot, { InventorySlots } from "../database/game/models/InventorySlot";
import { MissionsController } from "../missions/MissionsController";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { canDrinkTimePotion } from "./TimePotionUtils";
import type { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import Player from "../database/game/models/Player";
import { InventoryInfos } from "../database/game/models/InventoryInfo";
import {
	ItemCategory, ItemConstants, ItemNature, ItemRarity
} from "../../../../Lib/src/constants/ItemConstants";
import { GenericItem } from "../../data/GenericItem";
import { BlockingUtils } from "./BlockingUtils";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	Potion, PotionDataController
} from "../../data/Potion";
import { WeaponDataController } from "../../data/Weapon";
import { ArmorDataController } from "../../data/Armor";
import { ObjectItemDataController } from "../../data/ObjectItem";
import { ItemDataController } from "../../data/DataController";
import { crowniclesInstance } from "../../app";
import { logAfterCommit } from "../database/logs/logAfterCommit";
import { ItemRefusePacket } from "../../../../Lib/src/packets/events/ItemRefusePacket";
import { ItemAcceptPacket } from "../../../../Lib/src/packets/events/ItemAcceptPacket";
import { ItemEnchantment } from "../../../../Lib/src/types/ItemEnchantment";
import { EnchantmentConstants } from "../../../../Lib/src/constants/EnchantmentConstants";
import { ItemFoundPacket } from "../../../../Lib/src/packets/events/ItemFoundPacket";
import { BlessingManager } from "../blessings/BlessingManager";
import {
	creditMoneyUnderLock, MoneyReward
} from "../blessings/MoneyReward";
import {
	ReactionCollectorItemChoice,
	ReactionCollectorItemChoiceDrinkPotionReaction,
	ReactionCollectorItemChoiceItemReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorItemChoice";
import { ReactionCollectorInstance } from "./ReactionsCollector";
import {
	ReactionCollectorItemAccept,
	ReactionCollectorItemAcceptDrinkPotionReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorItemAccept";
import { ReactionCollectorAcceptReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ItemWithDetails } from "../../../../Lib/src/types/ItemWithDetails";
import { MainItem } from "../../data/MainItem";
import { SupportItem } from "../../data/SupportItem";
import {
	CommandDrinkCancelDrink, CommandDrinkPacketRes
} from "../../../../Lib/src/packets/commands/CommandDrinkPacket";
import {
	bufferUntilCommit, scheduleAfterCommit
} from "../../../../Lib/src/locks/scheduleAfterCommit";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import {
	easeAffectionUnderLock, runUnderAlterationsLock
} from "../alterations/PlayerAlterations";
import { TravelTime } from "../maps/TravelTime";
import { Homes } from "../database/game/models/Home";
import { getSlotCountForCategory } from "../../../../Lib/src/types/HomeFeatures";
import {
	buildNewItemSlotData, ItemSlotData, itemSlotDataEquals
} from "./ItemSlotUtils";


/**
 * Get the value of an item
 * @param item
 */
export function getItemValue(item: GenericItem): number {
	return Math.round(ItemConstants.RARITY.VALUES[item.rarity] + item.getItemAddedValue());
}


/**
 * Count how many potions the player have
 * @param invSlots
 */
export function countNbOfPotions(invSlots: InventorySlot[]): number {
	return invSlots.filter(slot => slot.isPotion() && slot.itemId !== 0).length;
}


/**
 * Whether the item counts for the missions about the rarity of an item (have, drink or cook one of a rarity): a remedy
 * does not, a herbal tea must not validate cooking an epic potion
 * @param item
 */
export function countsForRarityMissions(item: GenericItem): boolean {
	return !(item instanceof Potion && item.isRemedy());
}

/**
 * Check the missions of the player corresponding to a drink of a given potion
 * @param response
 * @param player
 * @param potion
 * @param inventorySlots
 */
export async function checkDrinkPotionMissions(response: CrowniclesPacket[], player: Player, potion: Potion, inventorySlots: InventorySlot[]): Promise<void> {
	await MissionsController.update(player, response, { missionId: "drinkPotion" });
	if (countsForRarityMissions(potion)) {
		await MissionsController.update(player, response, {
			missionId: "drinkPotionRarity",
			params: { rarity: potion.rarity }
		});
	}
	const tagsToVerify = potion.tags;
	if (tagsToVerify) {
		for (const tag of tagsToVerify) {
			await MissionsController.update(player, response, {
				missionId: tag,
				params: { tags: tagsToVerify }
			});
		}
	}
	if (potion.nature === ItemNature.NONE) {
		await MissionsController.update(player, response, { missionId: "drinkPotionWithoutEffect" });
	}
	if (potion.nature === ItemNature.ENERGY) {
		await MissionsController.update(player, response, { missionId: "drinkEnergyPotion" });
	}
	await MissionsController.update(player, response, {
		missionId: "havePotions",
		count: countNbOfPotions(inventorySlots),
		set: true
	});
}

export function toItemWithDetails(
	player: Player,
	item: GenericItem,
	itemLevel: number,
	itemEnchantmentId: string | null,
	remainingPotionUsages: number | null = null
): ItemWithDetails {
	if (item instanceof MainItem) {
		return item.getDisplayPacket(itemLevel, itemEnchantmentId ?? undefined, player.getMaxStatsValue());
	}
	if (item instanceof Potion) {
		return item.getDisplayPacket(player.getMaxStatsValue(), remainingPotionUsages ?? undefined);
	}
	return (item as SupportItem).getDisplayPacket(player.getMaxStatsValue());
}

type WhoIsConcerned = {
	player: Player;
	inventorySlots: InventorySlot[];
};

type ItemToGive = {
	item: GenericItem;
	slotData: ItemSlotData;
};

type ConcernedItems = {
	itemToGive: ItemToGive;
	itemToReplace?: InventorySlot;
	itemToReplaceInstance?: GenericItem;
};

type SellKeepItemOptions = {
	keepOriginal?: boolean;
	resaleMultiplier: number;
	autoSell?: boolean;
};

/**
 * Do not keep the original item
 * @param response
 * @param player
 * @param item
 * @param itemToReplace
 */
async function dontKeepOriginalItem(
	response: CrowniclesPacket[],
	player: Player,
	itemToGive: ItemToGive,
	itemToReplace: InventorySlot
): Promise<void> {
	const {
		item, slotData
	} = itemToGive;
	response.push(makePacket(ItemAcceptPacket, {
		itemWithDetails: toItemWithDetails(
			player,
			item,
			slotData.itemLevel,
			slotData.itemEnchantmentId,
			slotData.remainingPotionUsages
		)
	}));
	await InventorySlot.update(slotData, {
		where: {
			slot: itemToReplace.slot,
			itemCategory: itemToReplace.itemCategory,
			playerId: player.id
		}
	});
	await updateHaveItemRarityMission(player, response);
	crowniclesInstance?.logsDatabase.logItemGain(player.keycloakId, item)
		.then();
}

/**
 * Manage the money payment from a sold item
 * @param response
 * @param player
 * @param item
 * @param money
 * @returns the money actually credited, blessing included
 */
async function manageMoneyPayment(response: CrowniclesPacket[], player: Player, item: GenericItem, money: number): Promise<MoneyReward> {
	const reward = await creditMoneyUnderLock(player, {
		amount: money,
		response,
		reason: NumberChangeReason.ITEM_SELL
	});
	await MissionsController.update(player, response, {
		missionId: "sellItemWithGivenCost",
		params: { itemCost: money }
	});
	await MissionsController.update(player, response, {
		missionId: "sellItems"
	});
	await player.save();
	crowniclesInstance?.logsDatabase.logItemSell(player.keycloakId, item)
		.then();
	return reward;
}

/**
 * Manage the related actions of the item refusal
 * @param response
 * @param player
 * @param inventorySlots
 * @param item
 * @param reward
 * @param autoSell
 */
async function manageItemRefusal(response: CrowniclesPacket[], {
	player
}: WhoIsConcerned, item: GenericItem, reward: MoneyReward, autoSell: boolean): Promise<void> {
	const {
		money, ...bonus
	} = reward;
	response.push(makePacket(ItemRefusePacket, {
		item: {
			id: item.id,
			category: item.getCategory()
		},
		autoSell,
		soldMoney: money,
		...bonus
	}));
	await MissionsController.update(player, response, { missionId: "findOrBuyItem" });
	await player.reload();
	await MissionsController.update(player, response, {
		missionId: "havePotions",
		count: countNbOfPotions(await InventorySlots.getOfPlayer(player.id, true)),
		set: true
	});
}

/**
 * Sells or keep the item depending on the parameters
 * @param response
 * @param whoIsConcerned
 * @param item
 * @param itemToReplace
 * @param itemToReplaceInstance
 * @param keepOriginal
 * @param resaleMultiplier
 * @param autoSell
 */
async function sellOrKeepItem(
	response: CrowniclesPacket[],
	whoIsConcerned: WhoIsConcerned,
	{
		itemToGive,
		itemToReplace,
		itemToReplaceInstance
	}: ConcernedItems,
	{
		keepOriginal,
		resaleMultiplier,
		autoSell
	}: SellKeepItemOptions
): Promise<void> {
	const player = whoIsConcerned.player;
	let item = itemToGive.item;
	await player.reload();
	if (!keepOriginal) {
		await dontKeepOriginalItem(response, player, itemToGive, itemToReplace!);
		item = itemToReplaceInstance!;
		resaleMultiplier = 1;
	}
	let reward: MoneyReward = { money: 0 };
	if (item.getCategory() !== ItemCategory.POTION) {
		const money = Math.round(getItemValue(item) * resaleMultiplier);

		// For auto-sell scenarios, ensure we reload again before adding money to prevent race conditions
		if (autoSell) {
			await player.reload();
		}
		reward = await manageMoneyPayment(response, player, item, money);
	}
	await manageItemRefusal(response, whoIsConcerned, item, reward, autoSell ?? false);
}

/**
 * Get the end callback of the MoreThan2ItemsSwitching collector
 * @param whoIsConcerned
 * @param toTradeItem
 * @param tradableItems
 * @param sellKeepOptions
 */
function getMoreThan2ItemsSwitchingEndCallback(
	whoIsConcerned: WhoIsConcerned,
	itemToGive: ItemToGive,
	tradableItems: InventorySlot[],
	sellKeepOptions: SellKeepItemOptions
): (collector: ReactionCollectorInstance, response: CrowniclesPacket[]) => Promise<void> {
	return async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]): Promise<void> => {
		const reaction = collector.getFirstReaction();
		await whoIsConcerned.player.reload();

		const concernedItems: ConcernedItems = {
			itemToGive
		};

		if (reaction?.reaction.type === ReactionCollectorItemChoiceItemReaction.name) {
			const itemReaction = reaction.reaction.data as ReactionCollectorItemChoiceItemReaction;
			const invSlot = tradableItems.find(i => i.slot === itemReaction.slot)!;
			concernedItems.itemToReplace = invSlot;
			concernedItems.itemToReplaceInstance = invSlot.getItem() ?? undefined;
		}
		else {
			sellKeepOptions.keepOriginal = true;
		}

		BlockingUtils.unblockPlayer(whoIsConcerned.player.keycloakId, BlockingConstants.REASONS.ACCEPT_ITEM);

		if (reaction?.reaction.type === ReactionCollectorItemChoiceDrinkPotionReaction.name) {
			await consumePotion(response, itemToGive.item as Potion, whoIsConcerned.player);
			await MissionsController.update(whoIsConcerned.player, response, { missionId: "findOrBuyItem" });
			await checkDrinkPotionMissions(response, whoIsConcerned.player, itemToGive.item as Potion, await InventorySlots.getOfPlayer(whoIsConcerned.player.id, true));
		}
		else {
			await sellOrKeepItem(response, whoIsConcerned, concernedItems, sellKeepOptions);
		}
	};
}

type ItemsToManage = {
	itemToGive: ItemToGive;
	foundItem: ItemWithDetails;
	tradableItems: InventorySlot[];
};

/**
 * Manage more than 2 item to choose to keep in the inventory
 * @param response
 * @param context
 * @param player
 * @param whoIsConcerned
 * @param toTradeItem
 * @param tradableItems
 * @param sellKeepOptions
 * @param canDrinkThisPotion
 */
function manageMoreThan2ItemsSwitching(
	response: CrowniclesPacket[],
	context: PacketContext,
	whoIsConcerned: WhoIsConcerned,
	{
		itemToGive,
		foundItem,
		tradableItems
	}: ItemsToManage,
	sellKeepOptions: SellKeepItemOptions,
	canDrinkThisPotion: boolean
): void {
	const keycloakId = whoIsConcerned.player.keycloakId;
	tradableItems.sort((a: InventorySlot, b: InventorySlot) => a.slot > b.slot ? 1 : b.slot > a.slot ? -1 : 0);

	const collector = new ReactionCollectorItemChoice({
		foundItem
	},
	tradableItems.map(i => ({
		slot: i.slot,
		itemWithDetails: toItemWithDetails(
			whoIsConcerned.player,
			i.getItem()!,
			i.itemLevel,
			i.itemEnchantmentId,
			i.remainingPotionUsages
		)
	})),
	canDrinkThisPotion);

	response.push(new ReactionCollectorInstance(
		collector,
		context,
		{
			allowedPlayerKeycloakIds: [keycloakId],
			reactionLimit: 1,
			mainPacket: false
		},
		getMoreThan2ItemsSwitchingEndCallback(whoIsConcerned, itemToGive, tradableItems, sellKeepOptions)
	)
		.block(keycloakId, BlockingConstants.REASONS.ACCEPT_ITEM)
		.build());
}


export async function recordItemDelivery(response: CrowniclesPacket[], player: Player, item: GenericItem): Promise<void> {
	await MissionsController.update(player, response, { missionId: "findOrBuyItem" });
	await MissionsController.update(player, response, {
		missionId: "havePotions",
		count: countNbOfPotions(await InventorySlots.getOfPlayer(player.id, true)),
		set: true
	});
	await updateHaveItemRarityMission(player, response);
	logAfterCommit(logs => logs.logItemGain(player.keycloakId, item));
}

function getGiveItemToPlayerEndCallback(
	whoIsConcerned: WhoIsConcerned,
	concernedItems: ConcernedItems,
	resaleMultiplier: number
): (collector: ReactionCollectorInstance, response: CrowniclesPacket[]) => Promise<void> {
	return async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]): Promise<void> => {
		const reaction = collector.getFirstReaction();
		const isValidated = reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name;
		await whoIsConcerned.player.reload();

		BlockingUtils.unblockPlayer(whoIsConcerned.player.keycloakId, BlockingConstants.REASONS.ACCEPT_ITEM);

		if (reaction?.reaction.type === ReactionCollectorItemAcceptDrinkPotionReaction.name) {
			await consumePotion(response, concernedItems.itemToGive.item as Potion, whoIsConcerned.player);
			await MissionsController.update(whoIsConcerned.player, response, { missionId: "findOrBuyItem" });
			await checkDrinkPotionMissions(response, whoIsConcerned.player, concernedItems.itemToGive.item as Potion, await InventorySlots.getOfPlayer(whoIsConcerned.player.id, true));
		}
		else {
			await sellOrKeepItem(response, whoIsConcerned, concernedItems, {
				keepOriginal: !isValidated,
				resaleMultiplier
			});
		}
	};
}

/**
 * Determines if a potion can be drunk immediately based on its type and context
 * @param item - The item to check
 * @param canDrinkImmediately - Whether the context allows immediate drinking
 * @param player
 * @returns true if the potion can be drunk immediately, false otherwise
 */
function canPotionBeDrunkImmediately(item: GenericItem, canDrinkImmediately: boolean, player: Player): boolean {
	if (!(item instanceof Potion)) {
		return false;
	}

	const potion = item as Potion;

	// Fight potions cannot be drunk immediately, nor the remedies: only /drink checks the affection they cure
	if (potion.isFightPotion() || potion.isRemedy()) {
		return false;
	}

	if (item.nature !== ItemNature.TIME_SPEEDUP) {
		return true;
	}

	// TIME_SPEEDUP potions cannot be drunk immediately except if the context allows it, and under the same conditions as /drink
	return canDrinkImmediately && canDrinkTimePotion(player);
}

type GiveItemOptions = {
	resaleMultiplier?: number;
	canDrinkImmediately?: boolean;
	itemLevel?: number;
	itemEnchantmentId?: string | null;
};

/**
 * Number of items of a category the player can carry, the bonus of their home included
 * @param player
 * @param category
 */
async function getMaxSlotsForCategory(player: Player, category: ItemCategory): Promise<number> {
	const invInfo = await InventoryInfos.getOfPlayer(player.id);
	const home = await Homes.getOfPlayer(player.id);
	const homeBonus = home?.getLevel()?.features.inventoryBonus;
	return invInfo.slotLimitForCategory(category) + (homeBonus ? getSlotCountForCategory(homeBonus, category) : 0);
}

/**
 * Whether a found item is sold at once: every slot of its category already holds the very same item, unless it is a potion the player could drink
 * @param item
 * @param categorySlots - the slots of the player holding an item of the same category
 * @param slotData - the level and enchantment of the found item
 */
function isSoldAtOnce(item: GenericItem, categorySlots: InventorySlot[], slotData: ItemSlotData): boolean {
	if (item.getCategory() === ItemCategory.POTION && !(item as Potion).isFightPotion()) {
		return false;
	}
	return categorySlots.every((slot: InventorySlot) => itemSlotDataEquals(slot, slotData));
}

/**
 * The slot a found item would take the place of: the equipped one when the category has a single slot, the first backup one otherwise
 * @param inventorySlots
 * @param category
 * @param maxSlots
 */
function getItemToReplace(inventorySlots: InventorySlot[], category: ItemCategory, maxSlots: number): InventorySlot {
	return inventorySlots.filter((slot: InventorySlot) => (maxSlots === 1 ? slot.isEquipped() : slot.slot === 1) && slot.itemCategory === category)[0];
}

type ItemReplacement = {
	itemToGive: ItemToGive;
	foundItem: ItemWithDetails;
	itemToReplace: InventorySlot;
};

type ItemChoiceOptions = {
	resaleMultiplier: number;
	canDrinkThisPotion: boolean;
};

/**
 * The choice between a found item and the one it would replace, when its category has a single slot
 * @param context
 * @param whoIsConcerned
 * @param replacement - the found item and the slot it would take the place of
 * @param options - the share of its value a sold item brings, and whether a found potion can be drunk at once
 */
function buildItemAcceptCollector(
	context: PacketContext,
	whoIsConcerned: WhoIsConcerned,
	{
		itemToGive, foundItem, itemToReplace
	}: ItemReplacement,
	{
		resaleMultiplier, canDrinkThisPotion
	}: ItemChoiceOptions
): CrowniclesPacket {
	const { player } = whoIsConcerned;
	const itemToReplaceInstance = itemToReplace.getItem()!;
	return new ReactionCollectorInstance(
		new ReactionCollectorItemAccept(
			{
				itemWithDetails: toItemWithDetails(
					player,
					itemToReplaceInstance,
					itemToReplace.itemLevel,
					itemToReplace.itemEnchantmentId,
					itemToReplace.remainingPotionUsages
				),
				foundItem
			},
			canDrinkThisPotion
		),
		context,
		{
			allowedPlayerKeycloakIds: [player.keycloakId],
			reactionLimit: 1,
			mainPacket: false
		},
		getGiveItemToPlayerEndCallback(whoIsConcerned, {
			itemToGive,
			itemToReplace,
			itemToReplaceInstance
		}, resaleMultiplier)
	)
		.block(player.keycloakId, BlockingConstants.REASONS.ACCEPT_ITEM)
		.build();
}

/**
 * Gives an item to a player
 * @param response
 * @param context
 * @param player
 * @param item
 * @param options - Optional settings for giving the item
 */
export async function giveItemToPlayer(
	response: CrowniclesPacket[],
	context: PacketContext,
	player: Player,
	item: GenericItem,
	options: GiveItemOptions = {}
): Promise<void> {
	const {
		resaleMultiplier = 1, canDrinkImmediately = true, itemLevel = 0, itemEnchantmentId = null
	} = options;
	const slotData = buildNewItemSlotData(item, itemLevel, itemEnchantmentId);
	const itemToGive: ItemToGive = {
		item,
		slotData
	};
	const foundItem = toItemWithDetails(player, item, slotData.itemLevel, slotData.itemEnchantmentId, slotData.remainingPotionUsages);
	const kept = await player.giveItem(item, slotData.itemLevel, slotData.itemEnchantmentId);
	response.push(makePacket(ItemFoundPacket, {
		itemWithDetails: foundItem,
		kept
	}));

	if (kept) {
		await recordItemDelivery(response, player, item);
		return;
	}

	const inventorySlots = await InventorySlots.getOfPlayer(player.id);
	const whoIsConcerned = {
		player,
		inventorySlots
	};
	const category = item.getCategory();
	const maxSlots = await getMaxSlotsForCategory(player, category);
	const items = inventorySlots.filter((slot: InventorySlot) => slot.itemCategory === category);
	const canDrinkThisPotion = canPotionBeDrunkImmediately(item, canDrinkImmediately, player);

	if (isSoldAtOnce(item, items, slotData)) {
		await sellOrKeepItem(response, whoIsConcerned, {
			itemToGive
		}, {
			keepOriginal: true,
			resaleMultiplier,
			autoSell: true
		});
		return;
	}

	if (maxSlots >= 2) {
		manageMoreThan2ItemsSwitching(response, context, whoIsConcerned, {
			itemToGive,
			foundItem,
			tradableItems: items
		}, { resaleMultiplier }, canDrinkThisPotion);
		return;
	}

	response.push(buildItemAcceptCollector(context, whoIsConcerned, {
		itemToGive,
		foundItem,
		itemToReplace: getItemToReplace(inventorySlots, category, maxSlots)
	}, {
		resaleMultiplier,
		canDrinkThisPotion
	}));
}


/**
 * Generate a random rarity. Legendary is very rare and common is not rare at all
 * @param minRarity
 * @param maxRarity
 * @returns generated rarity
 */
export function generateRandomRarity(minRarity: ItemRarity = ItemRarity.COMMON, maxRarity: ItemRarity = ItemRarity.MYTHICAL): ItemRarity {
	const randomValue = RandomUtils.crowniclesRandom.integer(
		1 + (minRarity === ItemRarity.COMMON ? -1 : ItemConstants.RARITY.GENERATOR.VALUES[minRarity - 2]),
		ItemConstants.RARITY.GENERATOR.MAX_VALUE
		- (maxRarity === ItemRarity.MYTHICAL
			? 0
			: ItemConstants.RARITY.GENERATOR.MAX_VALUE
			- ItemConstants.RARITY.GENERATOR.VALUES[maxRarity - 1])
	);
	let rarity = ItemRarity.BASIC;
	do {
		rarity++; // We increase rarity until we find the generated one
	} while (randomValue > ItemConstants.RARITY.GENERATOR.VALUES[rarity - 1]);
	return rarity;
}


/**
 * Generate a random itemType
 * @returns
 */
export function generateRandomItemCategory(): ItemCategory {
	return RandomUtils.enumPick(ItemCategory);
}


const controllers = [
	WeaponDataController.instance,
	ArmorDataController.instance,
	PotionDataController.instance,
	ObjectItemDataController.instance
];

export type GenerateRandomItemOptions = {
	itemCategory?: ItemCategory;
	minRarity?: ItemRarity;
	maxRarity?: ItemRarity;
	subType?: ItemNature;
};

/**
 * Check if a controller has items available for a given rarity
 * @param controller The item data controller
 * @param rarity The rarity to check
 * @param subType Optional subType filter (for potions and objects)
 * @returns true if at least one item is available
 */
function hasItemsForRarity(
	controller: ItemDataController<GenericItem>,
	rarity: ItemRarity,
	subType?: ItemNature
): boolean {
	if (subType !== undefined) {
		return controller.hasItemWithNatureAndRarity(subType, rarity);
	}
	return controller.getAllIdsForRarity(rarity).length > 0;
}

/**
 * Get all available rarities for a given category and optional subType within the specified rarity range
 * @param controller The item data controller
 * @param minRarity Minimum rarity to consider
 * @param maxRarity Maximum rarity to consider
 * @param subType Optional subType filter (for potions and objects)
 * @returns Array of rarities that have at least one item available
 */
function getAvailableRarities(
	controller: ItemDataController<GenericItem>,
	minRarity: ItemRarity,
	maxRarity: ItemRarity,
	subType?: ItemNature
): ItemRarity[] {
	const availableRarities: ItemRarity[] = [];

	for (let rarity = minRarity; rarity <= maxRarity; rarity++) {
		if (hasItemsForRarity(controller, rarity, subType)) {
			availableRarities.push(rarity);
		}
	}

	return availableRarities;
}

/**
 * Check if the category supports subType filtering
 */
function categorySupportsSubType(category: ItemCategory): boolean {
	return [ItemCategory.POTION, ItemCategory.OBJECT].includes(category);
}

/**
 * Generate a random rarity from the available rarities
 * @param availableRarities Array of available rarities
 * @returns A randomly selected rarity
 */
function pickRandomRarityFrom(availableRarities: ItemRarity[]): ItemRarity {
	const clampedMinRarity = Math.min(...availableRarities) as ItemRarity;
	const clampedMaxRarity = Math.max(...availableRarities) as ItemRarity;

	let rarity: ItemRarity;
	do {
		rarity = generateRandomRarity(clampedMinRarity, clampedMaxRarity);
	} while (!availableRarities.includes(rarity));

	return rarity;
}

/**
 * Select a random item from the controller with the given rarity
 * @param controller The item data controller
 * @param rarity The rarity of the item
 * @param subType Optional subType for potions/objects
 * @returns A random item
 */
function selectRandomItemFromController(
	controller: ItemDataController<GenericItem>,
	rarity: ItemRarity,
	subType?: ItemNature
): GenericItem {
	if (subType !== undefined) {
		return (controller as PotionDataController | ObjectItemDataController).randomItem(subType, rarity);
	}

	const itemsIds = controller.getAllIdsForRarity(rarity);

	// The item is guaranteed to exist since itemsIds comes from the controller's own data
	return controller.getById(itemsIds[RandomUtils.crowniclesRandom.integer(0, itemsIds.length - 1)])!;
}

/**
 * Generates a random item given its category and the rarity limits
 * @param itemCategory
 * @param minRarity
 * @param maxRarity
 * @param subType
 * @throws Error if minRarity > maxRarity or if no item exists with the given criteria
 */
export function generateRandomItem(
	{
		itemCategory,
		minRarity,
		maxRarity,
		subType
	}: GenerateRandomItemOptions
): GenericItem {
	const effectiveMinRarity = minRarity ?? ItemRarity.COMMON;
	const effectiveMaxRarity = maxRarity ?? ItemRarity.MYTHICAL;

	if (effectiveMinRarity > effectiveMaxRarity) {
		throw new Error(
			`Invalid rarity range: minRarity (${effectiveMinRarity}) > maxRarity (${effectiveMaxRarity})`
		);
	}

	const category = itemCategory ?? generateRandomItemCategory();
	const controller = controllers[category];
	const effectiveSubType = categorySupportsSubType(category) ? subType : undefined;

	const availableRarities = getAvailableRarities(
		controller,
		effectiveMinRarity,
		effectiveMaxRarity,
		effectiveSubType
	);

	if (availableRarities.length === 0) {
		const subTypeInfo = effectiveSubType !== undefined ? `, subType: ${effectiveSubType}` : "";
		throw new Error(
			`No item exists with criteria: category: ${category}, rarity: [${effectiveMinRarity}-${effectiveMaxRarity}]${subTypeInfo}`
		);
	}

	const rarity = pickRandomRarityFrom(availableRarities);
	return selectRandomItemFromController(controller, rarity, effectiveSubType);
}

const LOOT_LEVEL_CHANCES: Record<1 | 2, number> = {
	1: 5,
	2: 1
};

/**
 * Generate a random level for a looted item based on LOOT_LEVEL_CHANCES
 * @returns The generated level (0, 1, or 2)
 */
export function generateRandomLootLevel(): number {
	const roll = RandomUtils.crowniclesRandom.realZeroToOneInclusive() * 100;
	if (roll < LOOT_LEVEL_CHANCES[2]) {
		return 2;
	}
	if (roll < LOOT_LEVEL_CHANCES[1] + LOOT_LEVEL_CHANCES[2]) {
		return 1;
	}
	return 0;
}

/**
 * Generate a random enchantment for a looted item (weapons and armors only)
 * @returns The enchantment ID or null if no enchantment
 */
export function generateRandomLootEnchantment(item: GenericItem): string | null {
	const category = item.getCategory();
	if (category !== ItemCategory.WEAPON && category !== ItemCategory.ARMOR) {
		return null;
	}
	const roll = RandomUtils.crowniclesRandom.realZeroToOneInclusive();
	if (roll >= EnchantmentConstants.LOOT_ENCHANTMENT_CHANCE) {
		return null;
	}
	return ItemEnchantment.getRandomEnchantmentForSlot(category).id;
}

/**
 * Give a random item
 * @param context
 * @param response
 * @param player
 */
export async function giveRandomItem(context: PacketContext, response: CrowniclesPacket[], player: Player): Promise<void> {
	const item = generateRandomItem({});
	await giveItemToPlayer(response, context, player, item, {
		itemLevel: generateRandomLootLevel(),
		itemEnchantmentId: generateRandomLootEnchantment(item)
	});
}

type TemporarySlotAndItemType = {
	slot: InventorySlot;
	item: GenericItem | null;
};


/**
 * Sort an item slots list by type then price
 * @param items
 */
export function sortPlayerItemList(items: InventorySlot[]): InventorySlot[] {
	return items.map(invSlot => ({
		slot: invSlot,
		item: invSlot.getItem()
	}))
		.sort(
			(a: TemporarySlotAndItemType, b: TemporarySlotAndItemType) =>
				a.slot.itemCategory !== b.slot.itemCategory
					? a.slot.itemCategory - b.slot.itemCategory
					: getItemValue(b.item!) - getItemValue(a.item!)
		)
		.map(e => e.slot);
}


/**
 * The rarities of the items of the given slots counting for the rarity missions
 * @param slots
 */
function raritiesCountingForMissions(slots: InventorySlot[]): ItemRarity[] {
	return slots
		.map(slot => slot.getItem())
		.filter((item): item is GenericItem => item !== null && countsForRarityMissions(item))
		.map(item => item.rarity);
}

/**
 * Checks if the given inventory slots have an item with a rarity of at least the given rarity, among the items counting
 * for the rarity missions
 * @param slots
 * @param rarity
 */
export function haveRarityOrMore(slots: InventorySlot[], rarity: ItemRarity): boolean {
	return raritiesCountingForMissions(slots).some(itemRarity => itemRarity >= rarity);
}

/**
 * Update the "haveItemRarity" mission using the highest rarity item the player currently owns.
 * Relying on the best owned rarity (instead of the rarity of a single item) makes the mission
 * validate as soon as the player possesses a qualifying item, regardless of how it was obtained
 * (found, withdrawn from the chest, swapped...) or the rarity of the item that triggered the update.
 * @param player
 * @param response
 */
export async function updateHaveItemRarityMission(player: Player, response: CrowniclesPacket[]): Promise<void> {
	const slots = await InventorySlots.getOfPlayer(player.id);
	const maxRarity = Math.max(ItemRarity.BASIC, ...raritiesCountingForMissions(slots)) as ItemRarity;
	await MissionsController.update(player, response, {
		missionId: "haveItemRarity",
		params: { rarity: maxRarity }
	});
}

/**
 * Get a portion of the model corresponding to the category number
 * @param category
 */
function getCategoryDataByName(category: ItemCategory): ItemDataController<GenericItem> | null {
	switch (category) {
		case ItemCategory.WEAPON:
			return WeaponDataController.instance;
		case ItemCategory.ARMOR:
			return ArmorDataController.instance;
		case ItemCategory.POTION:
			return PotionDataController.instance;
		case ItemCategory.OBJECT:
			return ObjectItemDataController.instance;
		default:
			return null;
	}
}

/**
 * Get an item by its id and its category number
 * @param itemId
 * @param category
 */
export function getItemByIdAndCategory(itemId: number, category: ItemCategory): GenericItem | null {
	const categoryDataController = getCategoryDataByName(category);
	if (!categoryDataController) {
		return null;
	}
	return itemId <= categoryDataController.getMaxId() && itemId > 0 ? categoryDataController.getById(itemId) ?? null : null;
}

/**
 * A found potion is consumed directly; a stored potion must still be in the selected slot.
 * Keep the inventory change, health gain and shorter affection in one transaction.
 */
export async function drinkHealthPotion(response: CrowniclesPacket[], potion: Potion, player: Player, slot?: number): Promise<void> {
	await runUnderAlterationsLock(player, async locked => {
		if (slot !== undefined && !await InventorySlots.removePotionIfHeld(locked.id, slot, potion.id)) {
			response.push(makePacket(CommandDrinkCancelDrink, {}));
			return;
		}
		await bufferUntilCommit(response, async packets => {
			const {
				applied, share
			} = await locked.addHealth({
				amount: Math.round(potion.power * BlessingManager.getInstance().getHealthPotionMultiplier()),
				response: packets,
				inlineAffectionShare: true,
				reason: NumberChangeReason.DRINK
			});
			const relief = await easeAffectionUnderLock(locked, potion.power, {
				response: packets, notify: false
			});
			packets.push(makePacket(CommandDrinkPacketRes, {
				value: applied,
				itemNature: potion.nature,
				...share
					? {
						healthAffectionShare: {
							affectionId: share.affectionId, nominal: share.nominal
						}
					}
					: {},
				...relief ? { relief } : {}
			}));
			if (slot !== undefined) {
				await checkDrinkPotionMissions(packets, locked, potion, await InventorySlots.getOfPlayer(locked.id, true));
				logPotionConsumption(locked, potion);
			}
		});
	});
}

/**
 * Take the stored potion out of its slot, unless it left it or cannot be drunk anymore since the choice was shown
 */
async function takeStoredPotion(player: Locked<Player>, potion: Potion, slot: number): Promise<boolean> {
	if (potion.nature === ItemNature.TIME_SPEEDUP && !canDrinkTimePotion(player)) {
		return false;
	}
	return await InventorySlots.removePotionIfHeld(player.id, slot, potion.id);
}

async function applyPotionUnderLock(player: Locked<Player>, potion: Potion): Promise<void> {
	switch (potion.nature) {
		case ItemNature.ENERGY:
			player.addEnergy(potion.power, NumberChangeReason.DRINK, await InventorySlots.getPlayerActiveObjects(player.id));
			break;
		case ItemNature.TIME_SPEEDUP:
			await TravelTime.timeTravel(player, potion.power, NumberChangeReason.DRINK);
			break;
		default:
			break;
	}
	await player.save();
}

function logPotionConsumption(player: Player, potion: Potion): void {
	scheduleAfterCommit(async () => {
		await crowniclesInstance.logsDatabase.logItemSell(player.keycloakId, potion);
	}, error => CrowniclesLogger.errorWithObj("Failed to log potion consumption", error));
}

/**
 * Consumes the given potion, in one transaction on the locked player
 * @param response
 * @param potion
 * @param player
 * @param slot - Where the potion is stored, undefined for a potion just found, whose missions are left to the caller
 */
export async function consumePotion(response: CrowniclesPacket[], potion: Potion, player: Player, slot?: number): Promise<void> {
	if (potion.nature === ItemNature.HEALTH) {
		await drinkHealthPotion(response, potion, player, slot);
		return;
	}
	await runUnderAlterationsLock(player, async locked => {
		if (slot !== undefined && !await takeStoredPotion(locked, potion, slot)) {
			response.push(makePacket(CommandDrinkCancelDrink, {}));
			return;
		}
		await bufferUntilCommit(response, async packets => {
			packets.push(makePacket(CommandDrinkPacketRes, {
				value: potion.power,
				itemNature: potion.nature
			}));
			await applyPotionUnderLock(locked, potion);
			if (slot !== undefined) {
				await checkDrinkPotionMissions(packets, locked, potion, await InventorySlots.getOfPlayer(locked.id, true));
				logPotionConsumption(locked, potion);
			}
		});
	});
}
