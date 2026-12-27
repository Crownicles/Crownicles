import { debtRepayment } from "@/src/collectors/CityCare";
import {
	CITY_REACTION_KINDS, CityMobileItem, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { formatMoney } from "@/src/display/Amounts";
import {
	enchantedItemForReaction, enchantmentTransferForReaction, itemSnapshotForReaction
} from "@/src/collectors/CityItemPresentation";
import { i18n } from "@/src/translations/i18n";
import {
	buysMaterials, upgradeForReaction, upgradePrice
} from "@/src/collectors/CityUpgrades";

/** What confirming the row takes, materials included when it buys them. The home station is free. */
function upgradeEnd(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): string | undefined {
	const upgrade = upgradeForReaction(reaction, snapshot);
	return upgrade ? upgradePrice(upgrade, buysMaterials(reaction)) : undefined;
}

function enchantmentTransferEnd(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): string | undefined {
	const transfer = enchantmentTransferForReaction(snapshot, reaction);
	return transfer ? formatMoney(transfer.target.cost) : undefined;
}

/** At the end of a row an amount reads as a price: what the player receives says so. */
function gain(money: number): string {
	return `+${formatMoney(money)}`;
}

function recycleEnd(snapshot: CityMobileSnapshot | undefined, item?: CityMobileItem): string | undefined {
	if (!item) {
		return undefined;
	}
	const recycle = snapshot?.scrapDealer?.recyclableItems.find(candidate => candidate.itemId === item.itemId && candidate.itemCategory === item.itemCategory);
	return recycle && recycle.recoveredMoney > 0 ? gain(recycle.recoveredMoney) : undefined;
}

function apartmentRentEnd(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): string | undefined {
	const apartmentId = (reaction.data as { apartmentId?: number }).apartmentId;
	const apartment = snapshot?.apartmentNotary?.ownedApartments.find(candidate => candidate.apartmentId === apartmentId);
	return apartment?.isRented && apartment.accumulatedRent > 0 ? gain(apartment.accumulatedRent) : undefined;
}

/** The first domain costs nothing. */
function domainPrice(cost: number): string {
	return cost > 0 ? formatMoney(cost) : i18n.t("app:city.free");
}

type EndResolver = (reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined, item?: CityMobileItem) => string | undefined;

const END_RESOLVERS: Partial<Record<ReactionCollectorReaction["type"], EndResolver>> = {
	[CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY]: (_reaction, snapshot) => snapshot?.guildDomainNotary ? domainPrice(snapshot.guildDomainNotary.cost) : undefined,
	[CITY_REACTION_KINDS.INN_MEAL]: reaction => formatMoney((reaction.data as { price: number }).price),
	[CITY_REACTION_KINDS.INN_ROOM]: reaction => formatMoney((reaction.data as { price: number }).price),
	[CITY_REACTION_KINDS.UPGRADE_ITEM]: upgradeEnd,
	[CITY_REACTION_KINDS.BLACKSMITH_UPGRADE]: upgradeEnd,
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_UPGRADE]: upgradeEnd,
	[CITY_REACTION_KINDS.BLACKSMITH_ENCHANTMENT_TRANSFER]: enchantmentTransferEnd,
	[CITY_REACTION_KINDS.ENCHANTER_DISENCHANT]: (reaction, snapshot) => enchantedItemForReaction(snapshot, reaction) ? i18n.t("app:city.free") : undefined,
	[CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE]: (_, snapshot, item) => recycleEnd(snapshot, item),
	[CITY_REACTION_KINDS.BUY_HOME]: (_, snapshot) => snapshot?.home?.manage?.newPrice === undefined ? undefined : formatMoney(snapshot.home.manage.newPrice),
	[CITY_REACTION_KINDS.UPGRADE_HOME]: (_, snapshot) => snapshot?.home?.manage?.upgradePrice === undefined ? undefined : formatMoney(snapshot.home.manage.upgradePrice),
	[CITY_REACTION_KINDS.MOVE_HOME]: (_, snapshot) => snapshot?.home?.manage?.movePrice === undefined ? undefined : formatMoney(snapshot.home.manage.movePrice),
	[CITY_REACTION_KINDS.APARTMENT_BUY]: (_, snapshot) => snapshot?.apartmentNotary?.forSale ? formatMoney(snapshot.apartmentNotary.forSale.price) : undefined,
	[CITY_REACTION_KINDS.APARTMENT_CLAIM_RENT]: apartmentRentEnd,
	[CITY_REACTION_KINDS.DOCTOR]: (_, snapshot) => snapshot?.doctorPrice === undefined ? undefined : formatMoney(snapshot.doctorPrice),
	[CITY_REACTION_KINDS.NOTARY_REPAY_DEBT]: (_, snapshot) => snapshot?.notaryDebt ? formatMoney(debtRepayment(snapshot.notaryDebt).amount) : undefined,
	[CITY_REACTION_KINDS.ROYAL_BLACKSMITH_VEIL_SETTING]: (_, snapshot) => snapshot?.royalBlacksmith?.veilSetting ? formatMoney(snapshot.royalBlacksmith.veilSetting.price) : undefined
};

export function cityRowEnd(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): string | undefined {
	return END_RESOLVERS[reaction.type]?.(reaction, snapshot, itemSnapshotForReaction(snapshot, reaction));
}
