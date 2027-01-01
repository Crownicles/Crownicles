import { ReactNode } from "react";
import {
	StyleSheet, View
} from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, ReactionCollectorData, SMALL_EVENT_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import {
	AMOUNT_UNITS, formatNumber
} from "@/src/display/Amounts";
import { missingMoneyLock } from "@/src/display/MissingMoney";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import {
	collectorDescription, eventPromptIcon, itemDisplayName
} from "@/src/collectors/CollectorLabels";
import { EventJournal } from "@/src/collectors/EventOutcomeScreen";
import {
	Button, Screen
} from "@/src/design/Primitives";
import { useSecondsLeft } from "@/src/collectors/CollectorPrompt";
import { ReplyCountdown } from "@/src/collectors/ReplyCountdown";
import {
	ActionBanner, Figure, Figures, Lock, Standing
} from "@/src/design/Sections";
import {
	inventoryItemDetails, inventoryItemEmblem
} from "@/src/components/InventoryItemRow";
import { ItemDetails } from "@/src/components/ItemDetails";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import { ShoppingBag } from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { useAnswerLock } from "@/src/collectors/useAnswerLock";
import { i18n } from "@/src/translations/i18n";

const styles = StyleSheet.create({
	actions: {
		marginTop: Theme.spacing.xl, gap: Theme.spacing.sm
	}
});

type ShopSmallEventData = Extract<ReactionCollectorData, {
	type: typeof SMALL_EVENT_DATA_KINDS.SHOP | typeof SMALL_EVENT_DATA_KINDS.EPIC_SHOP;
}>;

/** The level and stats are already in the item's caption, so the price is the only figure left. */
function itemFigures(data: ShopSmallEventData): Figure[] {
	return [
		{
			caption: i18n.t("app:collector.shop.fields.price"), value: formatNumber(data.data.price), unit: "money"
		}
	];
}

/** The item's name first, then the caption every item wears: rarity, level, stats, enchantment. */
function OfferedItem({ item }: { item: ItemWithDetails }): ReactNode {
	const emblem = inventoryItemEmblem(item);
	return <Standing
		{...emblem ? { emblem } : {}}
		caption={i18n.tArray("smallEvents:shop.types")[item.itemCategory] ?? ""}
		title={itemDisplayName(item)}
		subtitle={inventoryItemDetails(item)}
	/>;
}

/**
 * Buying or walking on, the same way for every travelling merchant. The offer has no other way out: a back button would turn
 * it down without saying so.
 */
export function MerchantOfferActions({
	item, endTime, locked, lock, onBuy, onLeave
}: {
	item: string;
	endTime: number;
	locked: boolean;

	/** Why the player cannot buy, known beforehand. */
	lock?: Lock | undefined;
	onBuy: () => void;
	onLeave: () => void;
}): ReactNode {
	return <View style={styles.actions}>
		<ActionBanner icon={ShoppingBag} label={i18n.t("app:city.shop.buyItem", { item })} pending={locked} onPress={onBuy} {...lock ? { lock } : {}} />
		<Button disabled={locked} onPress={onLeave}>{i18n.t("app:collector.shop.refuse")}</Button>
		<ReplyCountdown secondsLeft={useSecondsLeft(endTime)} pending={locked} />
	</View>;
}

/** A travelling merchant has one thing to sell, so the offer itself is the screen. */
export function SmallEventShopCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
}): ReactNode {
	const {
		answered, take
	} = useAnswerLock(submitting);
	const profile = usePlayerProfile();
	if (collector.data.type !== SMALL_EVENT_DATA_KINDS.SHOP
		&& collector.data.type !== SMALL_EVENT_DATA_KINDS.EPIC_SHOP) {
		return null;
	}
	const data = collector.data;
	const locked = answered || submitting;
	const choose = (index: number): void => {
		if (take()) {
			onChoose(index);
		}
	};
	const money = profile.status === "ready" ? profile.data.money : undefined;
	const priceLock = money === undefined ? undefined : missingMoneyLock(data.data.price, money, AMOUNT_UNITS.MONEY);
	const leave = (): void => choose(collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE));

	return (
		<Screen reading>
			<EventJournal reading emoji={eventPromptIcon(data)} story={collectorDescription(collector) ?? ""} />
			<OfferedItem item={data.data.item} />
			<ItemDetails item={data.data.item} />
			<Figures items={itemFigures(data)} />
			<MerchantOfferActions
				item={itemDisplayName(data.data.item)}
				endTime={collector.endTime}
				locked={locked}
				lock={priceLock}
				onBuy={(): void => choose(collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.ACCEPT))}
				onLeave={leave}
			/>
		</Screen>
	);
}
