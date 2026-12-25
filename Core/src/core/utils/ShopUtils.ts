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
	EndCallback, ReactionCollectorInstance
} from "./ReactionsCollector";
import { BlockingConstants } from "../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "./BlockingUtils";
import Player from "../database/game/models/Player";
import { ShopItemType } from "../../../../Lib/src/constants/LogsConstants";
import { ShopCurrency } from "../../../../Lib/src/constants/ShopConstants";
import { isApothecaryRemedy } from "../../../../Lib/src/utils/ApothecaryUtils";
import { scheduleAfterCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import {
	canAfford, chargePurchase
} from "./ShopPayment";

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
			shopCategories, player, additionalShopData = {}, onClose
		} = shop;
		additionalShopData.currency ??= ShopCurrency.MONEY;
		const interestingPlayerInfo = additionalShopData.currency === ShopCurrency.MONEY ? player : await PlayerMissionsInfos.getOfPlayer(player.id);
		const availableCurrency = interestingPlayerInfo instanceof Player ? interestingPlayerInfo.money : interestingPlayerInfo.gems;
		const collectorShop = new ReactionCollectorShop(shopCategories, availableCurrency, additionalShopData);
		const endCallback: EndCallback = async (collector, response) => {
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
			const reactionInstance = reaction.reaction.data as ReactionCollectorShopItemReaction;
			if (!isApothecaryRemedy(reactionInstance.shopItemId) && !canAfford(interestingPlayerInfo, reactionInstance.price, collectorShop.currency, response)) {
				return;
			}
			const item = shopCategories.find(category => category.id === reactionInstance.shopCategoryId)?.items
				.find(candidate => candidate.id === reactionInstance.shopItemId);
			if (!item) {
				response.push(makePacket(CommandShopClosed, {}));
				return;
			}
			const buyResult = await item.buyCallback(response, player.id, context, reactionInstance.amount);
			await this.completePurchase(shop, reactionInstance, buyResult, response);
		};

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

	private static async completePurchase(
		shop: ShopInformations,
		reaction: ReactionCollectorShopItemReaction,
		result: boolean | ShopUtilsBuyCallbackResult,
		response: CrowniclesPacket[]
	): Promise<void> {
		const purchase = typeof result === "boolean" ? { success: result } : result;
		if (!purchase.success) {
			return;
		}
		const {
			player, additionalShopData = {}, logger, cityId
		} = shop;
		if (!purchase.currencySpent) {
			await chargePurchase(player, additionalShopData.currency ?? ShopCurrency.MONEY, reaction.price, response);
		}
		await purchase.postPurchase?.();
		scheduleAfterCommit(async () => {
			if (typeof result !== "boolean") {
				response.push(this.buildGenericPurchasePacket(reaction, result, additionalShopData));
			}
			await logger?.(player.keycloakId, reaction.shopItemId, reaction.amount, cityId);
		}, error => CrowniclesLogger.errorWithObj("Failed to log shop purchase", error));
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
