import { ReactNode } from "react";
import {
	CITY_REACTION_KINDS, CityMobileSnapshot, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import {
	HOME_UPGRADE_CHANGES, HomeUpgradeChange
} from "ws-packets/src/objects/HomeUpgrade";
import {
	apartmentBenefits, apartmentRentedHere
} from "@/src/collectors/ApartmentBenefits";
import {
	Benefit, Benefits
} from "@/src/components/Benefits";
import {
	formatMoney, formatMoneyAndGems, formatNumber
} from "@/src/display/Amounts";
import { enchantmentEffect } from "@/src/collectors/CityGuildItems";
import {
	CircleAlert, Sparkles
} from "@/src/design/FightIcons";
import {
	Note, StoryNote
} from "@/src/design/Primitives";
import { gameRules } from "@/src/rules/GameRules";
import { firstHomeBenefits } from "@/src/collectors/FirstHomeBenefits";
import { Story } from "@/src/design/Story";
import { i18n } from "@/src/translations/i18n";
import { isUpgradeReaction } from "@/src/collectors/CityUpgrades";
import {
	cityUpgradeConfirm, cityUpgradeDetails
} from "@/src/collectors/CityUpgradeDetails";
import {
	cityRecycleConfirm, cityRecycleDetails
} from "@/src/collectors/CityRecycleDetails";
import type { RowConfirm } from "@/src/collectors/CityRows";

const UPGRADE_CHANGE_ICONS: Record<HomeUpgradeChange, string> = {
	[HOME_UPGRADE_CHANGES.CHEST]: "city.homeUpgrades.chest",
	[HOME_UPGRADE_CHANGES.BIGGER_CHEST]: "city.homeUpgrades.chest",
	[HOME_UPGRADE_CHANGES.INVENTORY_BONUS]: "city.homeUpgrades.chest",
	[HOME_UPGRADE_CHANGES.UPGRADE_ITEM_STATION]: "city.homeUpgrades.upgradeEquipment",
	[HOME_UPGRADE_CHANGES.BETTER_UPGRADE_ITEM_STATION]: "city.homeUpgrades.upgradeEquipment",
	[HOME_UPGRADE_CHANGES.BETTER_BED]: "city.homeUpgrades.bed",
	[HOME_UPGRADE_CHANGES.GARDEN]: "city.homeUpgrades.garden",
	[HOME_UPGRADE_CHANGES.BIGGER_GARDEN]: "city.homeUpgrades.garden",
	[HOME_UPGRADE_CHANGES.BETTER_GARDEN_EARTH]: "city.homeUpgrades.earthQuality",
	[HOME_UPGRADE_CHANGES.COOKING_STATION]: "city.homeUpgrades.cooking",
	[HOME_UPGRADE_CHANGES.BETTER_COOKING_STATION]: "city.homeUpgrades.cooking"
};

function upgradeBenefits(changes: HomeUpgradeChange[]): Benefit[] {
	return changes.map(change => ({
		key: change,
		iconPath: UPGRADE_CHANGE_ICONS[change],
		title: i18n.t(`app:city.upgradeChanges.${change}.title`),
		description: i18n.t(`app:city.upgradeChanges.${change}.description`)
	}));
}

function apartmentBuyBenefits(snapshot: CityMobileSnapshot | undefined): Benefit[] {
	const elsewhere = snapshot?.home?.elsewhere;
	const forSale = snapshot?.apartmentNotary?.forSale;
	return apartmentBenefits(apartmentRentedHere(snapshot), {
		...forSale ? { price: forSale.price } : {},
		...elsewhere ? { home: elsewhere } : {}
	});
}

const ROW_BENEFITS: Partial<Record<string, (snapshot: CityMobileSnapshot | undefined) => Benefit[]>> = {
	[CITY_REACTION_KINDS.BUY_HOME]: firstHomeBenefits,
	[CITY_REACTION_KINDS.UPGRADE_HOME]: snapshot => upgradeBenefits(snapshot?.home?.manage?.upgradeChanges ?? []),
	[CITY_REACTION_KINDS.APARTMENT_BUY]: apartmentBuyBenefits
};

function rowBenefits(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): Benefit[] {
	return ROW_BENEFITS[reaction.type]?.(snapshot) ?? [];
}

/** The notary's own words: the guild's treasury pays for a move, so its cost and what is left are read before confirming. */
function guildDomainDetails(snapshot: CityMobileSnapshot | undefined): ReactNode {
	const notary = snapshot?.guildDomainNotary;
	return notary
		? <>
			<Story>{i18n.t(`commands:report.city.guildDomain.${notary.hasDomain ? "notaryRelocateDescription" : "notaryPurchaseDescription"}`, {
				cost: formatNumber(notary.cost), treasury: formatNumber(notary.treasury)
			})}</Story>
			{!notary.hasDomain && notary.relocationCost !== undefined
				? <StoryNote>{i18n.t("app:city.guildDomainRelocation", { cost: formatMoney(notary.relocationCost) })}</StoryNote>
				: null}
		</>
		: null;
}

/** The apartment of the city being left is let no more, and its pending rent goes into the price of the move, as Core settles it. */
function endedRentDetails(snapshot: CityMobileSnapshot | undefined): ReactNode {
	const rented = snapshot?.apartmentNotary?.ownedApartments.find(apartment => apartment.isRented);
	if (!rented) {
		return null;
	}
	const { accumulatedRent } = rented;
	const deducted = accumulatedRent >= gameRules().apartment.minRentToClaim;
	return <>
		<StoryNote>{i18n.t("app:city.moveRent.stops", { mapLocationId: rented.mapLocationId })}</StoryNote>
		{accumulatedRent > 0
			? <Note>{i18n.t(`app:city.moveRent.${deducted ? "deducted" : "lost"}`, {
				amount: formatMoney(deducted ? Math.min(accumulatedRent, snapshot?.home?.manage?.movePrice ?? accumulatedRent) : accumulatedRent)
			})}</Note>
			: null}
	</>;
}

/** A home lets out the apartment of its own city, and only that one: moving ends one rent and may start another. */
function moveHomeDetails(snapshot: CityMobileSnapshot | undefined): ReactNode {
	const ended = endedRentDetails(snapshot);
	return snapshot?.home?.owned?.isApartment
		? <>
			{ended}
			<Note>{i18n.t("app:city.moveRent.starts")}</Note>
		</>
		: ended;
}

/** What the player weighs before confirming: everything a home upgrade or an apartment brings, or the craftsman's work order. */
export function cityRowDetails(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): ReactNode {
	if (isUpgradeReaction(reaction)) {
		return cityUpgradeDetails(reaction, snapshot);
	}
	if (reaction.type === CITY_REACTION_KINDS.SCRAP_DEALER_RECYCLE) {
		return cityRecycleDetails(reaction, snapshot);
	}
	if (reaction.type === CITY_REACTION_KINDS.GUILD_DOMAIN_NOTARY) {
		return guildDomainDetails(snapshot);
	}
	if (reaction.type === CITY_REACTION_KINDS.ENCHANT && snapshot?.enchanter) {
		return <Story>{enchantmentEffect(snapshot.enchanter.enchantmentId)}</Story>;
	}
	if (reaction.type === CITY_REACTION_KINDS.MOVE_HOME) {
		return moveHomeDetails(snapshot);
	}
	const benefits = rowBenefits(reaction, snapshot);
	return benefits.length > 0 ? <Benefits items={benefits} /> : null;
}

function enchantConfirm(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): RowConfirm | undefined {
	const cost = snapshot?.enchanter?.enchantmentCost;
	return reaction.type === CITY_REACTION_KINDS.ENCHANT && cost
		? {
			label: i18n.t("app:city.enchantFor", { cost: formatMoneyAndGems(cost.money, cost.gems) }), icon: Sparkles
		}
		: undefined;
}

/** Mernil works for free, but what he takes off is gone. */
function disenchantConfirm(reaction: ReactionCollectorReaction): RowConfirm | undefined {
	return reaction.type === CITY_REACTION_KINDS.ENCHANTER_DISENCHANT
		? {
			label: i18n.t("commands:report.city.buttons.disenchant"),
			icon: Sparkles,
			hint: {
				reason: i18n.t("app:city.disenchantDefinitive"), icon: CircleAlert
			}
		}
		: undefined;
}

/** The craftsman's own word on the confirm button: upgrade, buy and upgrade, or dismantle. */
export function cityRowConfirm(reaction: ReactionCollectorReaction, snapshot: CityMobileSnapshot | undefined): RowConfirm | undefined {
	return cityUpgradeConfirm(reaction, snapshot) ?? cityRecycleConfirm(reaction, snapshot) ?? enchantConfirm(reaction, snapshot) ?? disenchantConfirm(reaction);
}
