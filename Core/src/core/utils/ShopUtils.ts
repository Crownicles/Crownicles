import {
	additionalShopData,
	BuyCallbackResult,
	CommandShopClosed,
	CommandShopGenericPurchase,
	ReactionCollectorShop,
	ReactionCollectorShopCloseReaction,
	ReactionCollectorShopItemReaction,
	ShopCategory
} from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	EndCallback, ReactionCollectorController, ReactionCollectorInstance
} from "./ReactionsCollector";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "./BlockingUtils";
import Player from "../database/game/models/Player";
import { ShopItemType } from "../../../../Lib/src/constants/LogsConstants";
import { ShopCurrency } from "../../../../Lib/src/constants/ShopConstants";
import PlayerMissionsInfo, { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import {
	InventoryInfo, InventoryInfos
} from "../database/game/models/InventoryInfo";
import { PetEntity } from "../database/game/models/PetEntity";
import {
	LockKey, Locked
} from "../../../../Lib/src/locks/withLockedEntities";
import { withLockedPlayerAndMissions } from "./withLockedPlayerAndMissions";
import { getPlantReceiverLockKeys } from "./PlantDeliveryUtils";
import {
	bufferUntilCommit, scheduleAfterCommit
} from "../../../../Lib/src/locks/scheduleAfterCommit";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { isApothecaryRemedy } from "../../../../Lib/src/utils/ApothecaryUtils";
import {
	canAfford, chargePurchase
} from "./ShopPayment";

type ShopPurchase = {
	shop: ShopInformations;
	reaction: ReactionCollectorShopItemReaction;
};

/**
 * Callback fired when a shop collector is closed by the player or expires
 * without any purchase. Lets callers chain another collector instead of
 * sending the default `CommandShopClosed` terminator (#4268).
 */
export type OnShopCloseCallback = (response: CrowniclesPacket[]) => Promise<void>;

export type ShopInformations = {
	shopCategories: ShopCategory[];
	player: Player;
	additionalShopData?: additionalShopData & { currency?: ShopCurrency };
	logger?: (keycloakId: string, shopItemName: ShopItemType, amount?: number, cityId?: string) => Promise<void>;
	cityId?: string;
	shopId?: string;

	/*
	 * Optional hook invoked when the shop is closed by the player (close
	 * button) or expires without any purchase. When provided, the helper
	 * replaces the default `CommandShopClosed` packet so callers (e.g. the
	 * city shop flow) can re-open a parent collector — for instance to
	 * bring the player back to the main city menu instead of dismissing
	 * the UI entirely (#4268).
	 */
	onClose?: OnShopCloseCallback;
};

type ShopUtilsBuyCallbackResult = BuyCallbackResult & {
	postPurchase?: () => Promise<void>;
};

export abstract class ShopUtils {
	public static async createAndSendShopCollector(
		context: PacketContext,
		response: CrowniclesPacket[],
		shop: ShopInformations
	): Promise<void> {
		const {
			shopCategories, player, shopId
		} = shop;
		const additionalShopData = shop.additionalShopData ?? {};
		additionalShopData.currency ??= ShopCurrency.MONEY;
		const interestingPlayerInfo = await this.getCurrencyHolder(player, additionalShopData.currency);
		const availableCurrency = interestingPlayerInfo instanceof Player ? interestingPlayerInfo.money : interestingPlayerInfo.gems;
		const collectorShop = new ReactionCollectorShop(shopCategories, availableCurrency, additionalShopData, shopId);
		const endCallback: EndCallback = (collector, response): Promise<void> => this.handleShopReaction(context, response, {
			...shop, additionalShopData
		}, collector);

		const packet = new ReactionCollectorInstance(
			collectorShop,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId]
			},
			endCallback
		)
			.block(player.keycloakId, BlockingConstants.REASONS.SHOP)
			.build();

		response.push(packet);
	}

	private static async handleShopReaction(context: PacketContext, response: CrowniclesPacket[], shop: ShopInformations, collector: ReactionCollectorInstance): Promise<void> {
		const {
			player, onClose
		} = shop;
		const reaction = collector.getFirstReaction();
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.SHOP);
		BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.SHOP_CONFIRMATION);
		if (!reaction || reaction.reaction.type === ReactionCollectorShopCloseReaction.name) {
			if (onClose) {
				await onClose(response);
			}
			else {
				response.push(makePacket(CommandShopClosed, {}));
			}
			return;
		}
		await this.processPurchase(context, response, {
			shop,
			reaction: reaction.reaction.data as ReactionCollectorShopItemReaction
		});
	}

	private static async processPurchase(context: PacketContext, response: CrowniclesPacket[], purchase: ShopPurchase): Promise<void> {
		const {
			shop, reaction
		} = purchase;
		const {
			player, logger, cityId
		} = shop;
		const locks = await this.getAdditionalPurchaseLocks(player, reaction.shopItemId);
		let purchased = false;
		const purchaseResponse: CrowniclesPacket[] = [];
		try {
			purchased = await withLockedPlayerAndMissions(player.id, async lockedPlayer => {
				if (reaction.shopItemId === ShopItemType.LOVE_POINTS_VALUE && lockedPlayer.petId !== player.petId) {
					purchaseResponse.push(makePacket(CommandShopClosed, {}));
					return false;
				}
				return await this.buyItemUnderLock(context, purchaseResponse, lockedPlayer, purchase);
			}, locks);
		}
		catch (error) {
			ReactionCollectorController.discardUnpublishedCollectors(purchaseResponse);
			throw error;
		}

		// The caller may hold a transaction of its own: nothing is told nor logged if it rolls back
		await bufferUntilCommit(response, packets => {
			packets.push(...purchaseResponse);
			return Promise.resolve();
		});
		if (purchased) {
			scheduleAfterCommit(async () => {
				await logger?.(player.keycloakId, reaction.shopItemId, reaction.amount, cityId);
			}, error => CrowniclesLogger.errorWithObj("Failed to log shop purchase", error));
		}
	}

	private static async getCurrencyHolder(player: Player, currency: ShopCurrency): Promise<Player | PlayerMissionsInfo> {
		if (currency === ShopCurrency.MONEY) {
			return player;
		}
		return await PlayerMissionsInfos.getOfPlayer(player.id);
	}

	private static async getAdditionalPurchaseLocks(player: Player, itemType: ShopItemType): Promise<LockKey[]> {
		if (itemType === ShopItemType.PLANT_SLOT_EXTENSION || isApothecaryRemedy(itemType)) {
			await InventoryInfos.getOfPlayer(player.id);
			return [InventoryInfo.lockKey(player.id)];
		}
		if (itemType === ShopItemType.LOVE_POINTS_VALUE && player.petId !== null) {
			return [PetEntity.lockKey(player.petId)];
		}
		if (itemType >= ShopItemType.WEEKLY_PLANT_TIER_1 && itemType <= ShopItemType.WEEKLY_PLANT_TIER_3) {
			// The herbalist delivers into the home plant storage, whose row must be locked before the player one
			return await getPlantReceiverLockKeys(player);
		}
		return [];
	}

	private static async buyItemUnderLock(context: PacketContext, response: CrowniclesPacket[], player: Locked<Player>, purchase: ShopPurchase): Promise<boolean> {
		const {
			shop, reaction
		} = purchase;
		const data = shop.additionalShopData ?? {};
		const currency = data.currency ?? ShopCurrency.MONEY;
		const payer = await this.getCurrencyHolder(player, currency);

		// The apothecary checks the price and the quota again itself, on the rank of the player at the time of the purchase
		if (!isApothecaryRemedy(reaction.shopItemId) && !canAfford(payer, reaction.price, currency, response)) {
			return false;
		}
		const item = shop.shopCategories.find(category => category.id === reaction.shopCategoryId)?.items
			.find(candidate => candidate.id === reaction.shopItemId);
		if (!item) {
			response.push(makePacket(CommandShopClosed, {}));
			return false;
		}
		const buyResult = await item.buyCallback(response, player.id, context, reaction.amount);
		const isDetailedResult = typeof buyResult !== "boolean";
		const parsed: ShopUtilsBuyCallbackResult = isDetailedResult ? buyResult : { success: buyResult };
		if (!parsed.success) {
			return false;
		}
		await player.reload();
		if (!parsed.currencySpent) {
			await chargePurchase(player, currency, reaction.price, response);
		}
		await parsed.postPurchase?.();
		if (isDetailedResult) {
			response.push(this.buildGenericPurchasePacket(reaction, parsed, data));
		}
		return true;
	}

	private static buildGenericPurchasePacket(
		reactionInstance: ReactionCollectorShopItemReaction,
		buyResult: BuyCallbackResult,
		shopData: additionalShopData
	): CommandShopGenericPurchase {
		return makePacket(CommandShopGenericPurchase, {
			shopItemId: reactionInstance.shopItemId,
			amount: reactionInstance.amount,
			materials: buyResult.materials,
			...buyResult.plantsSentToHomeStorage ? { plantsSentToHomeStorage: buyResult.plantsSentToHomeStorage } : {},
			translationParams: this.getTranslationParams(reactionInstance.shopItemId, shopData)
		});
	}

	private static getTranslationParams(shopItemId: ShopItemType, shopData: additionalShopData): Record<string, string> | undefined {
		if (shopItemId >= ShopItemType.WEEKLY_PLANT_TIER_1 && shopItemId <= ShopItemType.WEEKLY_PLANT_TIER_3) {
			const tierIndex = shopItemId - ShopItemType.WEEKLY_PLANT_TIER_1;
			const plantId = shopData.weeklyPlants?.[tierIndex];
			if (plantId) {
				return { plantId: String(plantId) };
			}
		}
		return undefined;
	}
}
