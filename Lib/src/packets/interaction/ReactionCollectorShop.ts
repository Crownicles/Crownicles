import {
	ReactionCollector,
	ReactionCollectorCreationPacket,
	ReactionCollectorData,
	ReactionCollectorReaction
} from "./ReactionCollectorPacket";
import {
	CrowniclesPacket, PacketContext, PacketDirection, sendablePacket
} from "../CrowniclesPacket";
import { ItemWithDetails } from "../../types/ItemWithDetails";
import {
	ApothecaryCustomerRank, ShopCurrency
} from "../../constants/ShopConstants";
import {
	ShopItemType
} from "../../constants/LogsConstants";
import {
	PlantId, PlantReceptionFailure
} from "../../constants/PlantConstants";

/**
 * Map of materialId (as string) to quantity received
 */
export type MaterialDistribution = Record<string, number>;

export type BuyCallbackResult = {
	success: boolean;
	materials?: MaterialDistribution;

	/**
	 * Set when the buy callback already charged the price, under the same lock as the purchase itself
	 */
	currencySpent?: boolean;

	/**
	 * Bought plants that went straight to the home plant storage (plant inventory linked to the home)
	 */
	plantsSentToHomeStorage?: number;
};

export interface ShopItem {
	id: ShopItemType;

	price: number;

	amounts: readonly number[];

	buyCallback: (response: CrowniclesPacket[], player: number, context: PacketContext, amount: number) => boolean | BuyCallbackResult | Promise<boolean | BuyCallbackResult>;
}

export interface ShopCategory {
	id: string;

	items: ShopItem[];
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopClosed extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopAlreadyHaveBadge extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopBadgeBought extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopBoughtTooMuchDailyPotions extends CrowniclesPacket {
}

/**
 * The player already bought the remedies the apothecary sells them this week
 */
@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopBoughtTooMuchRemedies extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopNoPlantSlotAvailable extends CrowniclesPacket {
	/**
	 * Why the bought plants could not be received, when known
	 */
	reason?: PlantReceptionFailure;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopNoGardenForRemoteHarvestTalisman extends CrowniclesPacket {
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopNotEnoughCurrency extends CrowniclesPacket {
	missingCurrency!: number;

	currency!: ShopCurrency;
}

@sendablePacket(PacketDirection.BACK_TO_FRONT)
export class CommandShopGenericPurchase extends CrowniclesPacket {
	shopItemId!: ShopItemType;

	amount!: number;

	materials?: MaterialDistribution;

	plantsSentToHomeStorage?: number;

	translationParams?: Record<string, string>;
}

export class ReactionCollectorShopData extends ReactionCollectorData {
	availableCurrency!: number;

	currency!: ShopCurrency;

	additionalShopData!: additionalShopData;

	/** Which commerce the player walked into, for frontends that title the screen themselves. */
	shopId?: string;
}

export class ReactionCollectorShopItemReaction extends ReactionCollectorReaction {
	shopCategoryId!: string;

	shopItemId!: ShopItemType;

	price!: number;

	amount!: number;
}

export class ReactionCollectorShopCloseReaction extends ReactionCollectorReaction {

}

export type additionalShopData = {
	remainingPotions?: number;
	dailyPotion?: ItemWithDetails;
	gemToMoneyRatio?: number;
	remainingTokens?: number;
	weeklyPlants?: PlantId[];

	// In the same order, whether the player has room for at least one of them
	weeklyPlantsFit?: boolean[];
	thousandPoints?: number;

	// Whether the player has a side mission the mission swap can replace
	hasMissionToSkip?: boolean;

	// Whether the player has a pet the veterinarian can examine
	hasPet?: boolean;

	apothecary?: ApothecaryShopData;
};

type ApothecaryShopData = {

	// Remedies the apothecary still sells the player this week, absent for the renowned adventurers who buy without limit
	remainingRemedies?: number;

	// Rank the player is served at, which sets the price of the remedies
	customerRank: ApothecaryCustomerRank;
};

type ShopReaction = ReactionCollectorShopItemReaction | ReactionCollectorShopCloseReaction;
export type ReactionCollectorShopPacket = ReactionCollectorCreationPacket<
	ReactionCollectorShopData,
	ShopReaction
>;

export class ReactionCollectorShop extends ReactionCollector {
	public readonly currency!: ShopCurrency.MONEY | ShopCurrency.GEM;

	private readonly shopCategories!: ShopCategory[];

	private readonly availableCurrency!: number;

	private readonly additionalShopData!: additionalShopData;

	private readonly shopId?: string;

	constructor(
		shopCategories: ShopCategory[],
		availableCurrency: number,
		additionalShopData: additionalShopData & {
			currency?: ShopCurrency;
		} = {},
		shopId?: string
	) {
		super();
		this.shopCategories = shopCategories;
		this.availableCurrency = availableCurrency;
		this.currency = additionalShopData.currency ?? ShopCurrency.MONEY;
		this.additionalShopData = additionalShopData;
		this.shopId = shopId;
	}

	creationPacket(id: string, endTime: number): ReactionCollectorShopPacket {
		const reactions = [];
		for (const shopCategory of this.shopCategories) {
			for (const shopItem of shopCategory.items) {
				for (const amount of shopItem.amounts) {
					reactions.push(this.buildReaction(ReactionCollectorShopItemReaction, {
						shopCategoryId: shopCategory.id,
						shopItemId: shopItem.id,
						price: shopItem.price * amount,
						amount
					}));
				}
			}
		}

		reactions.push(this.buildReaction(ReactionCollectorShopCloseReaction, {}));

		return {
			id,
			endTime,
			reactions,
			data: this.buildData(ReactionCollectorShopData, {
				availableCurrency: this.availableCurrency,
				currency: this.currency,
				additionalShopData: this.additionalShopData,
				...this.shopId === undefined ? {} : { shopId: this.shopId }
			})
		};
	}
}
