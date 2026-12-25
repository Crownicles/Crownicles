import {
	BuyCallbackResult, CommandShopBoughtTooMuchRemedies, ShopItem
} from "../../../../Lib/src/packets/interaction/ReactionCollectorShop";
import {
	CommandReportCityInventoryFullRes, CommandReportCityOfferChangedRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import {
	COOKED_REMEDIES, CookedRemedy
} from "../../../../Lib/src/constants/AlterationConstants";
import {
	APOTHECARY_REMEDY_SHOP_ITEMS, getApothecaryRemedyPrice, getApothecaryWeeklyLimit
} from "../../../../Lib/src/utils/ApothecaryUtils";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	NumberChangeReason, ShopItemType
} from "../../../../Lib/src/constants/LogsConstants";
import { ShopCurrency } from "../../../../Lib/src/constants/ShopConstants";
import { DayOfTheWeek } from "../../../../Lib/src/constants/TimeConstants";
import {
	asSeconds, getNextWeekDayMidnight, millisecondsToSeconds
} from "../../../../Lib/src/utils/TimeUtils";
import {
	Locked, LockedRowNotFoundError
} from "../../../../Lib/src/locks/withLockedEntities";
import { bufferUntilCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import {
	CLS_TRANSACTION_KEY, runInChildContext
} from "../../../../Lib/src/locks/CLSNamespace";
import { RemedyPotion } from "../../data/Potion";
import { Player } from "../database/game/models/Player";
import { PlayerApothecaryQuota } from "../database/game/models/PlayerApothecaryQuota";
import {
	InventoryInfo, InventoryInfos
} from "../database/game/models/InventoryInfo";
import { LogsReadRequests } from "../database/logs/LogsReadRequests";
import { getRemedyPotion } from "../alterations/CookedRemedies";
import { findCityClosingAlteration } from "../alterations/CityAlterations";
import { recordItemDelivery } from "./ItemUtils";
import { canAfford } from "./ShopPayment";
import { withLockedPlayerAndMissions } from "./withLockedPlayerAndMissions";

// Purchases made before the consolidation still count towards this week's allowance.
const REMEDY_PURCHASES = [
	...Object.values(APOTHECARY_REMEDY_SHOP_ITEMS),
	ShopItemType.REMEDY_FIERY_BROTH,
	ShopItemType.REMEDY_STEW,
	ShopItemType.REMEDY_POULTICE,
	ShopItemType.REMEDY_CRYSTAL_OINTMENT
];

type RemedyAllowance = {
	remaining: number;
	nextPurchase?: Pick<PlayerApothecaryQuota, "playerId" | "weekEnd" | "bought">;
};

type RemedyOffer = {
	potion: RemedyPotion;
	price: number;
	cityId: string;
};

async function getRemedyAllowance(player: Player): Promise<RemedyAllowance> {
	const weeklyLimit = getApothecaryWeeklyLimit(player.level);
	if (!Number.isFinite(weeklyLimit)) {
		return { remaining: weeklyLimit };
	}
	const quota = await PlayerApothecaryQuota.findByPk(player.id);
	const weekEnd = asSeconds(Math.floor(millisecondsToSeconds(getNextWeekDayMidnight(DayOfTheWeek.SUNDAY))));

	// Bootstrap once from pre-migration sales. Subsequent weeks reset independently of delayed audit logs.
	const bought = quota
		? quota.weekEnd === weekEnd ? quota.bought : 0
		: await runInChildContext({ [CLS_TRANSACTION_KEY]: null }, () => LogsReadRequests.getAmountOfShopItemsBoughtByPlayerThisWeek(player.keycloakId, REMEDY_PURCHASES));
	return {
		remaining: Math.max(0, weeklyLimit - bought),
		nextPurchase: {
			playerId: player.id, weekEnd, bought: bought + 1
		}
	};
}

export async function getRemainingApothecaryRemedies(player: Player): Promise<number> {
	return (await getRemedyAllowance(player)).remaining;
}

// Merchant prices stay independent of the difficulty of cooking the remedy at home.
const PRICE_TIERS: Record<CookedRemedy, number> = {
	[COOKED_REMEDIES.HERBAL_TEA]: 1,
	[COOKED_REMEDIES.MOON_INFUSION]: 3,
	[COOKED_REMEDIES.HOT_SOUP]: 2,
	[COOKED_REMEDIES.HEALING_BALM]: 3
};

export function getHighestRemedyPrice(level: number): number {
	return getApothecaryRemedyPrice(level, Math.max(...Object.values(PRICE_TIERS)));
}

function matchesOffer(player: Player, offer: RemedyOffer): boolean {
	return player.insideCity && player.getCurrentCityId() === offer.cityId
		&& !player.isDead() && !findCityClosingAlteration(player, new Date())
		&& offer.price === getApothecaryRemedyPrice(player.level, PRICE_TIERS[offer.potion.remedy]);
}

function refuseOffer(response: CrowniclesPacket[]): BuyCallbackResult {
	response.push(makePacket(CommandReportCityOfferChangedRes, {}));
	return { success: false };
}

async function payForRemedyUnderLock(buyer: Locked<Player>, price: number, response: CrowniclesPacket[]): Promise<void> {
	const payment = {
		amount: price, response, reason: NumberChangeReason.SHOP
	};
	await buyer.spendMoney(payment);
	if (payment.amount !== price) {
		throw new Error(`Incomplete remedy payment for player ${buyer.id}`);
	}
}

async function buyRemedyUnderLock(buyer: Locked<Player>, offer: RemedyOffer, response: CrowniclesPacket[]): Promise<BuyCallbackResult> {
	if (!matchesOffer(buyer, offer)) {
		return refuseOffer(response);
	}
	if (!canAfford(buyer, offer.price, ShopCurrency.MONEY, response)) {
		return { success: false };
	}
	const {
		remaining, nextPurchase
	} = await getRemedyAllowance(buyer);
	if (!remaining) {
		response.push(makePacket(CommandShopBoughtTooMuchRemedies, {}));
		return { success: false };
	}
	if (!await buyer.giveItem(offer.potion)) {
		response.push(makePacket(CommandReportCityInventoryFullRes, {}));
		return { success: false };
	}
	await bufferUntilCommit(response, async packets => {
		await payForRemedyUnderLock(buyer, offer.price, packets);
		if (nextPurchase) {
			await PlayerApothecaryQuota.upsert(nextPurchase);
		}
		await recordItemDelivery(packets, buyer, offer.potion);
	});
	return {
		success: true, currencySpent: true
	};
}

async function buyRemedy(playerId: number, offer: RemedyOffer, response: CrowniclesPacket[]): Promise<BuyCallbackResult> {
	await InventoryInfos.getOfPlayer(playerId);
	try {
		return await withLockedPlayerAndMissions(playerId, buyer => buyRemedyUnderLock(buyer, offer, response), [InventoryInfo.lockKey(playerId)]);
	}
	catch (error) {
		if (!(error instanceof LockedRowNotFoundError)) {
			throw error;
		}
		return refuseOffer(response);
	}
}

function getRemedyShopItem(remedy: CookedRemedy, player: Player, cityId: string): ShopItem {
	const offer = {
		potion: getRemedyPotion(remedy),
		price: getApothecaryRemedyPrice(player.level, PRICE_TIERS[remedy]),
		cityId
	};
	return {
		id: APOTHECARY_REMEDY_SHOP_ITEMS[remedy],
		price: offer.price,
		amounts: [1],
		buyCallback: (response, playerId) => buyRemedy(playerId, offer, response)
	};
}

/**
 * The remedies the apothecary sells the player, at the price of their level
 * @param player
 * @param cityId
 */
export function getApothecaryShopItems(player: Player, cityId: string): ShopItem[] {
	return Object.values(COOKED_REMEDIES).map(remedy => getRemedyShopItem(remedy, player, cityId));
}
