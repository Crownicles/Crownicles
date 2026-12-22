import { GenericItem } from "../../../data/GenericItem";
import Player from "../../database/game/models/Player";
import { Maps } from "../../maps/Maps";
import { ExecuteSmallEventLike } from "../../../data/SmallEvent";
import {
	getItemValue, giveItemToPlayer, toItemWithDetails
} from "../../utils/ItemUtils";
import {
	EndCallback, ReactionCollectorInstance
} from "../../utils/ReactionsCollector";
import { BlockingConstants } from "../../../../../Lib/src/constants/BlockingConstants";
import { BlockingUtils } from "../../utils/BlockingUtils";
import {
	SmallEventAnyShopAcceptedPacket,
	SmallEventAnyShopCannotBuyPacket,
	SmallEventAnyShopRefusedPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventAnyShopPacket";
import { SmallEventConstants } from "../../../../../Lib/src/constants/SmallEventConstants";
import { NumberChangeReason } from "../../../../../Lib/src/constants/LogsConstants";
import { CrowniclesPacket } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollector,
	ReactionCollectorAcceptReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorAnyShopSmallEventData } from "../../../../../Lib/src/packets/interaction/ReactionCollectorAnyShopSmallEvent";
import { withLockedPlayerAndMissionsSafe } from "../../utils/withLockedPlayerAndMissionsSafe";
import { refuseSpendingWhileInDebt } from "../../death/FrozenMoney";
import { getMerchantKarmaPrice } from "../../../../../Lib/src/utils/KarmaUtils";

export type ShopSmallEventItem = {
	item: GenericItem;
	price: number;
	multiplier: number;
};

export abstract class Shop<
	Accept extends SmallEventAnyShopAcceptedPacket,
	Refuse extends SmallEventAnyShopRefusedPacket,
	CannotBuy extends SmallEventAnyShopCannotBuyPacket,
	Collector extends ReactionCollector
> {
	canBeExecuted = Maps.isOnContinent;

	abstract getRandomItem(): GenericItem | Promise<GenericItem>;

	abstract getPriceMultiplier(player: Player): number | Promise<number>;

	abstract getAcceptPacket(): Accept;

	abstract getRefusePacket(): Refuse;

	abstract getCannotBuyPacket(): CannotBuy;

	abstract getPopulatedReactionCollector(basePacket: ReactionCollectorAnyShopSmallEventData, shopItem: ShopSmallEventItem): Collector;

	/**
	 * Called after a successful purchase. Override this method to add custom logic after buying an item.
	 * @param _player
	 * @param _shopItem
	 * @param _response
	 */
	async afterPurchase(_player: Player, _shopItem: ShopSmallEventItem, _response: CrowniclesPacket[]): Promise<void> {
		// Default implementation does nothing
	}

	public executeSmallEvent: ExecuteSmallEventLike = async (player, {
		response, context
	}) => {
		const itemMultiplier = await this.getPriceMultiplier(player);
		const randomItem = await this.getRandomItem();
		const karmaPrice = getMerchantKarmaPrice(player.karma);
		const itemPrice = Math.round(getItemValue(randomItem) * itemMultiplier * karmaPrice.multiplier);
		const shopItem = {
			item: randomItem,
			price: itemPrice,
			multiplier: itemMultiplier
		};

		const collector = this.getPopulatedReactionCollector({
			item: toItemWithDetails(player, randomItem, 0, null),
			price: itemPrice,
			...karmaPrice.reaction ? { karmaReaction: karmaPrice.reaction } : {}
		}, shopItem);

		const packet = new ReactionCollectorInstance(
			collector,
			context,
			{
				allowedPlayerKeycloakIds: [player.keycloakId]
			},
			this.callbackShopSmallEvent(player, shopItem)
		)
			.block(player.keycloakId, BlockingConstants.REASONS.MERCHANT)
			.build();

		response.push(packet);
	};

	private callbackShopSmallEvent(player: Player, shopItem: ShopSmallEventItem): EndCallback {
		return async (collector: ReactionCollectorInstance, response: CrowniclesPacket[]) => {
			BlockingUtils.unblockPlayer(player.keycloakId, BlockingConstants.REASONS.MERCHANT);
			await withLockedPlayerAndMissionsSafe(player, "shop endCallback", async lockedPlayer => {
				const reaction = collector.getFirstReaction();
				const isValidated = reaction && reaction.reaction.type === ReactionCollectorAcceptReaction.name;
				if (isValidated && refuseSpendingWhileInDebt(lockedPlayer, response)) {
					return;
				}
				const canBuy = lockedPlayer.money >= shopItem.price;
				response.push(!isValidated ? this.getRefusePacket() : !canBuy ? this.getCannotBuyPacket() : this.getAcceptPacket());
				if (!isValidated || !canBuy) {
					return;
				}
				await giveItemToPlayer(response, collector.context, lockedPlayer, shopItem.item, { resaleMultiplier: SmallEventConstants.SHOP.RESALE_MULTIPLIER });
				await lockedPlayer.spendMoney({
					amount: shopItem.price,
					response,
					reason: NumberChangeReason.SMALL_EVENT
				});
				await lockedPlayer.save();
				await this.afterPurchase(lockedPlayer, shopItem, response);
			});
		};
	}
}
