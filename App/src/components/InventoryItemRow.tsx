import { ReactNode } from "react";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import { MainItem } from "ws-packets/src/objects/MainItem";
import { MainItemStat } from "ws-packets/src/objects/MainItemStat";
import { SupportItem } from "ws-packets/src/objects/SupportItem";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import {
	itemDisplayName, itemIconPath
} from "@/src/collectors/CollectorLabels";
import { consumableEffect } from "@/src/display/ItemEffects";
import { i18n } from "@/src/translations/i18n";
import { joinFacts } from "@/src/display/Facts";
import { heldBack } from "@/src/display/HeldBack";
import { EmptyState } from "@/src/design/Primitives";
import { EntryRow } from "@/src/design/Sections";
import {
	formatNumber, formatSignedNumber
} from "@/src/display/Amounts";

export const MAIN_ITEM_STATS = [
	"attack",
	"defense",
	"speed"
] as const;
export type MainItemStatName = typeof MAIN_ITEM_STATS[number];

/** What the stat is worth once the player's level caps it. */
export function statValue(stat: MainItemStat): number {
	return Math.min(stat.baseValue + stat.upgradeValue, stat.maxValue);
}

/** The full value, upgrades included, before the player's level caps it. */
export function uncappedStatValue(stat: MainItemStat): number {
	return stat.baseValue + stat.upgradeValue;
}

/** Like Discord, an item only shows the figures it gives. */
export function givenStats(item: MainItem): MainItemStatName[] {
	return MAIN_ITEM_STATS.filter(stat => item[stat].baseValue !== 0);
}

export function isMainItem(item: ItemWithDetails): item is MainItem {
	return !("nature" in item);
}

/** Which figures an item is listed with: what it is worth to the player, or its own, where it is only stored. */
export const ITEM_FIGURES = {
	WORTH: "worth", OWN: "own"
} as const;
export type ItemFigures = typeof ITEM_FIGURES[keyof typeof ITEM_FIGURES];

/** Like Discord, a figure the player's level holds back says what it is worth, then its full value under a lock. */
function statFigure(stat: MainItemStat, figures: ItemFigures): string {
	const value = statValue(stat);
	const full = uncappedStatValue(stat);
	if (figures === ITEM_FIGURES.OWN) {
		return formatNumber(full);
	}
	return full > value ? heldBack(formatNumber(full), formatNumber(value)) : formatNumber(value);
}

function mainItemStats(item: MainItem, figures: ItemFigures): string {
	return givenStats(item).map(stat => i18n.t("app:inventory.stat", {
		emoji: AppIcons.getIcon(`unitValues.${stat}`), value: statFigure(item[stat], figures)
	}))
		.join(" ");
}

/** What an item wins or loses on each figure against the one it would replace; null for what cannot be compared, empty when nothing changes. */
export function itemGap(item: ItemWithDetails, reference: ItemWithDetails | undefined): string | null {
	if (!isMainItem(item) || !reference || !isMainItem(reference)) {
		return null;
	}
	return MAIN_ITEM_STATS.map(stat => ({
		stat, gap: statValue(item[stat]) - statValue(reference[stat])
	})).filter(({ gap }) => gap !== 0)
		.map(({
			stat, gap
		}) => i18n.t("app:inventory.stat", {
			emoji: AppIcons.getIcon(`unitValues.${stat}`), value: formatSignedNumber(gap)
		}))
		.join(" ");
}

/** Potions with several sips tell how many are left. */
function remainingUsages(item: SupportItem): string | null {
	if (!item.maxUsages || item.maxUsages <= 1) {
		return null;
	}
	return i18n.t("app:inventory.usages", {
		usages: item.usages ?? item.maxUsages, max: item.maxUsages
	});
}

/** One line saying what an item is, in the order Discord writes it, the same wherever an item is listed. */
export function inventoryItemDetails(item: ItemWithDetails, figures: ItemFigures = ITEM_FIGURES.WORTH): string {
	const rarity = i18n.t(`items:rarities.${item.rarity}`);
	if (!isMainItem(item)) {
		return joinFacts([
			rarity,
			consumableEffect(item),
			remainingUsages(item)
		]);
	}
	return joinFacts([
		rarity,
		item.itemLevel > 0 ? i18n.t("app:inventory.level", { level: item.itemLevel }) : null,
		mainItemStats(item, figures),
		item.itemEnchantmentId ? i18n.t(`items:enchantments.${item.itemEnchantmentId}`) : null
	]);
}

export function itemEmoji(item: ItemWithDetails): string | null {
	const path = itemIconPath(item);
	return path ? AppIcons.getIconOrNull(path) : null;
}

export function inventoryItemEmblem(item: ItemWithDetails): ReactNode {
	const icon = itemEmoji(item);
	return icon ? <TwemojiIcon emoji={icon} size={Theme.dimensions.headerIcon} /> : undefined;
}

export function InventoryItemRow({
	item, location, onPress, disabled
}: {
	item: ItemWithDetails; location?: string; onPress?: () => void; disabled?: boolean;
}): ReactNode {
	if (item.id === 0) {
		const label = i18n.t("app:profile.inventory.emptySlot");
		return location === undefined ? <EmptyState>{label}</EmptyState> : <EntryRow title={label} end={location} />;
	}
	return <EntryRow
		emblem={inventoryItemEmblem(item)}
		title={itemDisplayName(item)}
		subtitle={inventoryItemDetails(item)}
		end={location}
		onPress={onPress}
		disabled={disabled}
	/>;
}
