import {
	ReactNode, useState
} from "react";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import {
	inventoryItemDetails, inventoryItemEmblem, isMainItem
} from "@/src/components/InventoryItemRow";
import { enchantmentEffect } from "@/src/collectors/CityGuildItems";
import { itemDisplayName } from "@/src/collectors/CollectorLabels";
import {
	Coins, Droplets, Gift, LucideIcon, Package, Swords, X
} from "@/src/design/FightIcons";
import {
	Button, ButtonRow, CountBadge, Note
} from "@/src/design/Primitives";
import {
	ActionBanner, ExpandableEntry, Lock, LockHint, Refusal, useSectionStyles
} from "@/src/design/Sections";
import { ItemDetails } from "@/src/components/ItemDetails";
import { ExpandedEntry } from "@/src/design/useExpandedEntry";
import { formatMoney } from "@/src/display/Amounts";
import { TwemojiText } from "@/src/design/TwemojiText";
import {
	InventoryItem, InventoryItemActions, ITEM_ACTIONS, ItemAction, ItemActionChoice
} from "@/src/store/useInventoryItemActions";
import { i18n } from "@/src/translations/i18n";

const ACTION_ICONS: Record<ItemAction, LucideIcon> = {
	[ITEM_ACTIONS.EQUIP]: Swords,
	[ITEM_ACTIONS.DEPOSIT]: Package,
	[ITEM_ACTIONS.DRINK]: Droplets,
	[ITEM_ACTIONS.DAILY]: Gift,
	[ITEM_ACTIONS.SELL]: Coins,
	[ITEM_ACTIONS.DISCARD]: X
};

/** Parting with an item cannot be undone, so it takes a second tap on the same button, which says so. */
const CONFIRMATIONS: Partial<Record<ItemAction, string>> = {
	[ITEM_ACTIONS.SELL]: "app:sale.confirmSell",
	[ITEM_ACTIONS.DISCARD]: "app:sale.confirmDiscard"
};

function isIrreversible(action: ItemAction): boolean {
	return action in CONFIRMATIONS;
}

export function inventoryItemKey(entry: InventoryItem): string {
	return `${entry.kind}-${entry.slot}`;
}

/** Why one of the item's actions is refused, told on the closed row already; a full reserve only shows once unfolded. */
function closedRowLock(choices: ItemActionChoice[]): Lock | undefined {
	return choices.find(choice => choice.lock && choice.action !== ITEM_ACTIONS.DEPOSIT)?.lock;
}

/** What the item is, then the refusal: both are read from here by a screen reader, along with the name of the row. */
function ItemCaption({
	lock, children
}: {
	lock?: Lock; children: string;
}): ReactNode {
	const sectionStyles = useSectionStyles();
	return <>
		<TwemojiText textStyle={sectionStyles.caption}>{children}</TwemojiText>
		{lock ? <LockHint lock={lock} /> : null}
	</>;
}

function actionLabel(action: ItemAction, confirming: boolean): string {
	return i18n.t(confirming ? "app:inventory.actions.confirm" : `app:inventory.actions.${action}`);
}

type ActionPress = {
	confirming: ItemAction | null; pending: boolean; press: (action: ItemAction) => void;
};

function MainItemAction({
	choice, pending, press, badge
}: {
	choice: ItemActionChoice; pending: boolean; press: (action: ItemAction) => void; badge: number;
}): ReactNode {
	return <ActionBanner
		icon={ACTION_ICONS[choice.action]}
		label={actionLabel(choice.action, false)}
		pending={pending}
		badge={badge}
		{...choice.lock ? { lock: choice.lock } : {}}
		onPress={(): void => press(choice.action)}
	/>;
}

function OtherItemAction({
	choice, state
}: {
	choice: ItemActionChoice; state: ActionPress;
}): ReactNode {
	const confirming = state.confirming === choice.action;
	return <Button
		icon={ACTION_ICONS[choice.action]}
		variant={confirming ? "danger" : "secondary"}
		disabled={state.pending || Boolean(choice.lock)}
		onPress={(): void => state.press(choice.action)}
	>{actionLabel(choice.action, confirming)}</Button>;
}

function enchantmentOf(item: ItemWithDetails): string | null {
	return isMainItem(item) ? item.itemEnchantmentId ?? null : null;
}

/** The question the second tap answers, with the money it brings when it sells and the enchantment that goes with the item. */
function confirmationText(action: ItemAction | null, {
	item, sellPrice
}: InventoryItem): string | undefined {
	const confirmation = action ? CONFIRMATIONS[action] : undefined;
	if (!confirmation) {
		return undefined;
	}
	const question = action === ITEM_ACTIONS.SELL && sellPrice
		? i18n.t("app:sale.confirmSellFor", { price: formatMoney(sellPrice) })
		: i18n.t(confirmation);
	const enchantmentId = enchantmentOf(item);
	return enchantmentId
		? `${question} ${i18n.t("app:sale.losesEnchantment", { enchantment: i18n.t(`items:enchantments.${enchantmentId}`) })}`
		: question;
}

function OtherItemActions({
	choices, state, entry
}: {
	choices: ItemActionChoice[]; state: ActionPress; entry: InventoryItem;
}): ReactNode {
	const confirmation = confirmationText(state.confirming, entry);
	return <>
		{choices.length > 0 ? <ButtonRow>{choices.map(choice => <OtherItemAction key={choice.action} choice={choice} state={state} />)}</ButtonRow> : null}
		{confirmation ? <Note>{confirmation}</Note> : null}
		{choices.flatMap(choice => choice.lock ? [<LockHint key={choice.action} lock={choice.lock} />] : [])}
	</>;
}

/**
 * The most likely action as the dark bar, the others as buttons under it; parting with the item asks twice.
 * A refusal stays under the buttons that caused it, in the open sheet, rather than closing it unanswered.
 */
function ItemActions({
	entry, choices, actions, onDone, badge
}: {
	entry: InventoryItem;
	choices: ItemActionChoice[];
	actions: InventoryItemActions;
	onDone: () => void;
	badge: number;
}): ReactNode {
	const [confirming, setConfirming] = useState<ItemAction | null>(null);
	const [refusal, setRefusal] = useState<string | null>(null);
	const press = (action: ItemAction): void => {
		setRefusal(null);
		if (isIrreversible(action) && confirming !== action) {
			setConfirming(action);
			return;
		}
		setConfirming(null);
		actions.run(action, entry).then(result => {
			if (result === null) {
				onDone();
				return;
			}
			setRefusal(result);
		})
			.catch(console.error);
	};
	const main = isIrreversible(choices[0].action) ? undefined : choices[0];
	return <>
		{main ? <MainItemAction choice={main} pending={actions.pending} press={press} badge={badge} /> : null}
		<OtherItemActions choices={main ? choices.slice(1) : choices} entry={entry} state={{
			confirming, pending: actions.pending, press
		}} />
		{refusal ? <Refusal>{refusal}</Refusal> : null}
	</>;
}

/** An item of the inventory, which unfolds to show what it is worth and what can be done with it. */
export function InventoryItemCard({
	entry, choices, actions, unfolding, badge = 0
}: {
	entry: InventoryItem;
	choices: ItemActionChoice[];
	actions: InventoryItemActions;
	unfolding: ExpandedEntry<string>;
	badge?: number;
}): ReactNode {
	const key = inventoryItemKey(entry);
	const expanded = unfolding.isExpanded(key);
	const enchantmentId = enchantmentOf(entry.item);
	const lock = expanded ? undefined : closedRowLock(choices);
	return <ExpandableEntry
		emblem={inventoryItemEmblem(entry.item)}
		label={itemDisplayName(entry.item)}
		caption={<ItemCaption {...lock ? { lock } : {}}>{inventoryItemDetails(entry.item)}</ItemCaption>}
		end={badge > 0 ? <CountBadge count={badge} /> : undefined}
		expanded={expanded}
		onToggle={(): void => unfolding.toggle(key)}
		testID={`inventory-item-${key}`}
	>
		<ItemDetails item={entry.item} {...entry.worn ? { reference: entry.worn } : {}} />
		{enchantmentId ? <Note>{enchantmentEffect(enchantmentId)}</Note> : null}
		{choices.length > 0 ? <ItemActions entry={entry} choices={choices} actions={actions} onDone={unfolding.collapse} badge={badge} /> : null}
	</ExpandableEntry>;
}
