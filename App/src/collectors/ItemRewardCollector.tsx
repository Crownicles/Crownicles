import {
	ReactNode, useState
} from "react";
import {
	Text, View
} from "react-native";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, ITEM_DATA_KINDS, ITEM_REACTION_KINDS
} from "ws-packets/src/fromServer/collectors";
import { ItemWithDetails } from "ws-packets/src/objects/ItemWithDetails";
import { soundOfFoundItem } from "@/src/audio/FoundSounds";
import {
	isPotionCategory, itemDisplayName
} from "@/src/collectors/CollectorLabels";
import { usePlayerPseudo } from "@/src/collectors/EventOutcomeScreen";
import { useChooseOnce } from "@/src/collectors/ShopCollector";
import {
	inventoryItemDetails, inventoryItemEmblem, isMainItem, itemGap
} from "@/src/components/InventoryItemRow";
import { EQUIPPED_SLOT } from "@/src/store/useInventoryItemActions";
import { joinLines } from "@/src/display/Paragraphs";
import { ItemDetails } from "@/src/components/ItemDetails";
import { plainStory } from "@/src/display/Markdown";
import {
	Note, Screen, SectionHeader
} from "@/src/design/Primitives";
import {
	ActionBanner, Card, ExpandableEntry, JournalEntry
} from "@/src/design/Sections";
import {
	Check, Droplets
} from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { TwemojiText } from "@/src/design/TwemojiText";
import { useLargeText } from "@/src/design/useLargeText";
import { i18n } from "@/src/translations/i18n";

const useStyles = createStyles(colors => ({
	banners: { gap: Theme.spacing.sm },
	comparison: { marginTop: Theme.spacing.xl },
	question: {
		fontFamily: Theme.fonts.extraBold, fontSize: Theme.fontSize.hero, lineHeight: Theme.lineHeight.hero, letterSpacing: Theme.letterSpacing.hero, color: colors.ink
	},
	itemHead: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md
	},
	item: {
		gap: Theme.spacing.lg, padding: Theme.spacing.lg, borderWidth: 1, borderColor: colors.line, borderRadius: Theme.radius
	},
	newItem: {
		borderColor: colors.gold, backgroundColor: colors.goldWash
	},
	itemBody: {
		flex: 1, minWidth: 0
	},
	itemName: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	itemDetails: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	tag: {
		overflow: "hidden", paddingVertical: Theme.spacing.xs, paddingHorizontal: Theme.spacing.chipHorizontal, borderRadius: Theme.pillRadius, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.muted, backgroundColor: colors.wash
	},

	/** In large text, beside the name it would leave a few letters per line. */
	tagBelow: {
		alignSelf: "flex-start", marginTop: Theme.spacing.xs
	},
	newTag: {
		color: colors.goldInk, backgroundColor: colors.paper
	}
}));

type ItemRewardProps = {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
};

function reactionIndex(collector: ReactionCollectorCreation, type: string): number {
	return collector.reactions.findIndex(reaction => reaction.type === type);
}

/**
 * An item with which of the two it is written on it: a find often looks like what it would replace. The way to
 * keep it sits in its own card, so the choice is read where the item is.
 */
function TaggedItem({
	item, fresh = false, children
}: {
	item: ItemWithDetails; fresh?: boolean; children?: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const largeText = useLargeText();
	const tag = <Text style={[
		styles.tag,
		fresh && styles.newTag,
		largeText && styles.tagBelow
	]}>{i18n.t(fresh ? "app:collector.item.newTag" : "app:equipment.equipped")}</Text>;
	return <View style={[styles.item, fresh && styles.newItem]}><View style={styles.itemHead}>
		{inventoryItemEmblem(item)}
		<View style={styles.itemBody}>
			<Text style={styles.itemName}>{itemDisplayName(item)}</Text>
			<TwemojiText textStyle={styles.itemDetails}>{inventoryItemDetails(item)}</TwemojiText>
			{largeText ? tag : null}
		</View>
		{largeText ? null : tag}
	</View>{children}</View>;
}

/** Discord posts the find on its own before asking anything: the item, with the stats it comes with. */
function FoundItemJournal({
	item, question, children
}: {
	item: ItemWithDetails; question?: string; children?: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const pseudo = usePlayerPseudo();
	return <JournalEntry
		reading
		title={plainStory(i18n.t("commands:inventory.randomItemTitle", { pseudo }))}
		effects={[]}
		sound={soundOfFoundItem(item.rarity)}
	>
		{question ? <Text style={styles.question} accessibilityRole="header">{question}</Text> : null}
		<TaggedItem item={item} fresh>{children}</TaggedItem>
	</JournalEntry>;
}

/** The find's figures, each with what it wins or loses against the item it would replace. */
function FoundAgainst({
	found, current, worn = true
}: {
	found: ItemWithDetails;
	current: ItemWithDetails;

	/** Whether the item it would replace is worn, rather than kept in reserve. */
	worn?: boolean;
}): ReactNode {
	const styles = useStyles();
	return isMainItem(found) && isMainItem(current)
		? <View style={styles.comparison}><ItemDetails item={found} reference={current} tags={{
			compared: i18n.t(worn ? "app:equipment.equipped" : "app:equipment.reserve"), shown: i18n.t("app:collector.item.newTag")
		}} /></View>
		: null;
}

/** What taking the find in place of an item changes, on the closed row of that item. */
function swapGap(found: ItemWithDetails, replaced: ItemWithDetails): string | null {
	const gap = itemGap(found, replaced);
	return gap ? i18n.t("app:collector.item.swapGap", { gap }) : null;
}

/** One way out, with what goes in exchange written inside the same button; keeping things as they are is drawn light. */
function KeepChoice({
	label, given, onPress, locked, quiet = false
}: {
	label: string;
	given: ItemWithDetails;
	onPress: () => void;
	locked: boolean;
	quiet?: boolean;
}): ReactNode {
	const potion = isPotionCategory(given.itemCategory);
	return <ActionBanner
		icon={Check}
		label={label}
		detail={i18n.t(potion ? "app:collector.item.thrown" : "app:collector.item.sold", { item: itemDisplayName(given) })}
		quiet={quiet}
		pending={locked}
		onPress={onPress}
	/>;
}

/** Drinking the find on the spot leaves the inventory as it is. */
function DrinkFind({
	index, choose, locked
}: {
	index: number; choose: (index: number) => void; locked: boolean;
}): ReactNode {
	return index >= 0
		? <ActionBanner
			icon={Droplets}
			label={i18n.t("app:collector.choices.drinkPotion")}
			quiet
			pending={locked}
			onPress={(): void => choose(index)}
		/>
		: null;
}

/** The inventory is full: every item of the same kind is listed, and the one given away is confirmed in place. */
export function ItemChoiceCollector({
	collector, onChoose, submitting
}: ItemRewardProps): ReactNode {
	const styles = useStyles();
	const [openIndex, setOpenIndex] = useState<number>();
	const {
		locked, choose
	} = useChooseOnce(onChoose, submitting);
	if (collector.data.type !== ITEM_DATA_KINDS.CHOICE) {
		return null;
	}
	const { foundItem } = collector.data.data;
	const found = itemDisplayName(foundItem);
	const refuseIndex = reactionIndex(collector, ITEM_REACTION_KINDS.CHOICE_REFUSE);

	return (
		<Screen reading>
			<FoundItemJournal item={foundItem} />
			<SectionHeader>{i18n.t("app:collector.item.chooseToSell", { item: found })}</SectionHeader>
			<Card>{collector.reactions.map((reaction, index) => {
				if (reaction.type !== ITEM_REACTION_KINDS.CHOICE_ITEM) {
					return null;
				}
				const item = reaction.data.itemWithDetails;
				const worn = reaction.data.slot === EQUIPPED_SLOT;
				return <ExpandableEntry
					key={reaction.data.slot}
					emblem={inventoryItemEmblem(item)}
					label={itemDisplayName(item)}
					caption={joinLines([inventoryItemDetails(item), swapGap(foundItem, item)])}
					{...worn ? { end: <Text style={styles.tag}>{i18n.t("app:equipment.equipped")}</Text> } : {}}
					dimmed={locked}
					expanded={openIndex === index}
					onToggle={(): void => setOpenIndex(openIndex === index ? undefined : index)}
				>
					<FoundAgainst found={foundItem} current={item} worn={worn} />
					<KeepChoice
						label={i18n.t("app:collector.item.take")}
						given={item}
						locked={locked}
						onPress={(): void => choose(index)}
					/>
				</ExpandableEntry>;
			})}</Card>
			<View style={styles.banners}>
				{refuseIndex >= 0 ? <KeepChoice label={i18n.t("app:collector.item.keepAll")} given={foundItem} quiet locked={locked} onPress={(): void => choose(refuseIndex)} /> : null}
				<DrinkFind index={reactionIndex(collector, ITEM_REACTION_KINDS.CHOICE_DRINK_POTION)} choose={choose} locked={locked} />
			</View>
			{submitting ? <Note>{i18n.t("app:collector.answering")}</Note> : null}
		</Screen>
	);
}

/** A single slot of that kind: Discord asks whether the item already held should make room for the find. */
export function ItemAcceptCollector({
	collector, onChoose, submitting
}: ItemRewardProps): ReactNode {
	const {
		locked, choose
	} = useChooseOnce(onChoose, submitting);
	if (collector.data.type !== ITEM_DATA_KINDS.ACCEPT) {
		return null;
	}
	const {
		foundItem, itemWithDetails
	} = collector.data.data;
	const acceptIndex = reactionIndex(collector, GENERIC_REACTION_KINDS.ACCEPT);
	const refuseIndex = reactionIndex(collector, GENERIC_REACTION_KINDS.REFUSE);

	return (
		<Screen reading>
			<FoundItemJournal item={foundItem} question={i18n.t("app:collector.item.whichToKeep")}>
				<FoundAgainst found={foundItem} current={itemWithDetails} />
				{acceptIndex >= 0 ? <KeepChoice label={i18n.t("app:collector.item.take")} given={itemWithDetails} locked={locked} onPress={(): void => choose(acceptIndex)} /> : null}
				<DrinkFind index={reactionIndex(collector, ITEM_REACTION_KINDS.ACCEPT_DRINK_POTION)} choose={choose} locked={locked} />
			</FoundItemJournal>
			<SectionHeader>{i18n.t("app:collector.item.current")}</SectionHeader>
			<TaggedItem item={itemWithDetails}>
				{refuseIndex >= 0 ? <KeepChoice label={i18n.t("app:collector.item.keep")} given={foundItem} quiet locked={locked} onPress={(): void => choose(refuseIndex)} /> : null}
			</TaggedItem>
			{submitting ? <Note>{i18n.t("app:collector.answering")}</Note> : null}
		</Screen>
	);
}
