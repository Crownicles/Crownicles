import { ReactNode } from "react";
import { View } from "react-native";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import { MainItem } from "ws-packets/src/objects/MainItem";
import { MainItemStat } from "ws-packets/src/objects/MainItemStat";
import {
	givenStats, isMainItem, MAIN_ITEM_STATS, MainItemStatName, statValue, uncappedStatValue
} from "@/src/components/InventoryItemRow";
import {
	StatColumns, StatDelta, StatLine
} from "@/src/components/StatLine";
import { itemDisplayName } from "@/src/collectors/CollectorLabels";
import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

/** The figures shown: those the item gives, and those the compared item gives, so a loss is not hidden. */
function shownStats(item: MainItem, reference?: MainItem): MainItemStatName[] {
	const given = givenStats(item);
	const compared = reference ? givenStats(reference) : [];
	return MAIN_ITEM_STATS.filter(stat => given.includes(stat) || compared.includes(stat));
}

function isCapped(item: MainItem): boolean {
	return MAIN_ITEM_STATS.some(stat => uncappedStatValue(item[stat]) > statValue(item[stat]));
}

/** The full value of a figure, only when the player's level holds it back. */
function cappedFigure(stat: MainItemStat): string | undefined {
	const full = uncappedStatValue(stat);
	return full > statValue(stat) ? formatNumber(full) : undefined;
}

function comparable(reference?: ItemWithDetails): MainItem | undefined {
	return reference && isMainItem(reference) ? reference : undefined;
}

function ItemStatLine({
	item, compared, stat, heldBackColumns, last
}: {
	item: MainItem; compared?: MainItem; stat: MainItemStatName; heldBackColumns: boolean; last: boolean;
}): ReactNode {
	const value = statValue(item[stat]);
	const capped = cappedFigure(item[stat]);
	const comparedCapped = compared && cappedFigure(compared[stat]);
	return <StatLine
		unit={stat}
		label={i18n.t(`app:equipment.stats.${stat}`)}
		value={formatNumber(value)}
		{...capped === undefined ? {} : { capped }}
		{...compared ? { compared: formatNumber(statValue(compared[stat])) } : {}}
		{...comparedCapped === undefined ? {} : { comparedCapped }}
		heldBackColumns={heldBackColumns}
		last={last}
	>{compared ? <StatDelta value={value} reference={statValue(compared[stat])} /> : null}</StatLine>;
}

/**
 * What the one-line caption of an item cannot say: what a swap wins or loses on each figure, and the
 * full value the player's level holds back. Anything else is already in the caption, so nothing is drawn.
 */
export function ItemDetails({
	item, reference, tags
}: {
	item: ItemWithDetails;
	reference?: ItemWithDetails;

	/** Which one each column is, when a find is weighed against what the player has; else the item worn against one kept aside. */
	tags?: {
		compared: string; shown: string;
	};
}): ReactNode {
	if (!isMainItem(item)) {
		return null;
	}
	const compared = comparable(reference);
	if (!compared && !isCapped(item)) {
		return null;
	}
	const stats = shownStats(item, compared);
	const heldBackColumns = isCapped(item) || compared !== undefined && isCapped(compared);
	return <View testID="item-details">
		{compared
			? <StatColumns
				heldBackColumns={heldBackColumns}
				compared={{
					tag: tags?.compared ?? i18n.t("app:equipment.equipped"), name: itemDisplayName(compared)
				}}
				shown={{
					tag: tags?.shown ?? i18n.t("app:equipment.reserve"), name: itemDisplayName(item)
				}}
			/>
			: null}
		{stats.map((stat, index) => <ItemStatLine heldBackColumns={heldBackColumns} key={stat} item={item} compared={compared} stat={stat} last={index === stats.length - 1} />)}
	</View>;
}
