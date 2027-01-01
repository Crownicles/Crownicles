import { ReactNode } from "react";
import { InventoryOutcome as Outcome } from "@/src/store/useInventoryOutcome";
import { DrinkRes } from "ws-packets/src/fromServer/drink/DrinkRes";
import { ItemNature } from "ws-packets/src/objects/ItemNature";
import { ItemRefusedRes } from "ws-packets/src/fromServer/inventory/ItemRefusedRes";
import { UnitIcon } from "@/src/components/UnitIcon";
import {
	isPotionCategory, itemDisplayName, itemIconPath
} from "@/src/collectors/CollectorLabels";
import { AppIcons } from "@/src/AppIcons";
import { soundOfFoundItem } from "@/src/audio/FoundSounds";
import { Sound } from "@/src/audio/Sounds";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { plainStory } from "@/src/display/Markdown";
import {
	Toast, ToastValue
} from "@/src/design/Sections";
import {
	formatMoney, formatNumber
} from "@/src/display/Amounts";
import {
	affectionName, healthShareStory
} from "@/src/display/Affections";
import { joinLines } from "@/src/display/Paragraphs";
import {
	effectAmount, formatDurationMinutes, itemEffect, MILLISECONDS_PER_MINUTE, natureUnit
} from "@/src/display/ItemEffects";
import { i18n } from "@/src/translations/i18n";
import {
	inventoryItemDetails, itemGap
} from "@/src/components/InventoryItemRow";

const MILLISECONDS_PER_HOUR = 60 * MILLISECONDS_PER_MINUTE;
const EMBLEM_SIZE = 22;

/** The unit the emblem wears when nothing was gained: a discarded item, or a bonus still recharging. */
const NO_GAIN_UNIT = "none";
const WAITING_UNIT = "time";

type OutcomeToast = {
	unit: string; title: string; subtitle: string; value?: ToastValue; icon?: string; sound?: Sound;
};

function gain(amount: string, unit: string): ToastValue {
	return {
		amount: i18n.t("app:inventoryActions.gain", { amount }), unit
	};
}

/** The coins a blessing added are already in the amount shown: they only get a line under it. */
function withBlessing(subtitle: string, bonus: number | undefined): string {
	return joinLines([subtitle, bonus ? i18n.t("app:inventoryActions.blessingBonus", { bonus: formatMoney(bonus) }) : null]);
}

/** A potion is thrown away, anything else is sold, and a duplicate find says so; short, for a line beside the amount. */
function refusedTitleKey(autoSell: boolean, potion: boolean): string {
	if (autoSell) {
		return "app:inventoryActions.duplicateSold";
	}
	return potion ? "app:inventoryActions.destroyed" : "app:inventoryActions.sold";
}

function refusedToast({
	item, autoSell, soldMoney, moneyBlessingBonus
}: ItemRefusedRes): OutcomeToast {
	const potion = isPotionCategory(item.category);
	const title = i18n.t(refusedTitleKey(autoSell, potion));
	return potion || soldMoney <= 0
		? {
			unit: NO_GAIN_UNIT, title, subtitle: itemDisplayName(item)
		}
		: {
			unit: "money", title, subtitle: withBlessing(itemDisplayName(item), moneyBlessingBonus), value: gain(formatNumber(soldMoney), "money"), sound: "purse"
		};
}

/** What the potion did beyond its own effect: what the affection of the player made of it, and the time it took off that affection. */
function drinkDetails({
	healthAffectionShare, relief, remedyDoses, value, itemNature
}: DrinkRes): string {
	return joinLines([
		itemNature === ItemNature.REMEDY ? i18n.t("app:inventoryActions.doses", { count: remedyDoses ?? 1 }) : itemEffect(itemNature, value),
		healthAffectionShare && plainStory(healthShareStory({
			...healthAffectionShare, affected: value
		})),
		relief && i18n.t(relief.ended ? "app:inventoryActions.reliefEnded" : "app:inventoryActions.relief", {
			affection: affectionName(relief.id), time: formatDurationMinutes(relief.minutesSaved)
		})
	]);
}

function drinkToast(packet: DrinkRes): OutcomeToast {
	const {
		itemNature, value
	} = packet;
	const unit = natureUnit(itemNature);
	const remedyIcon = itemNature === ItemNature.REMEDY ? AppIcons.getIconOrNull(`itemNatures.${ItemNature.REMEDY}`) : null;
	return {
		unit: unit ?? NO_GAIN_UNIT,
		title: i18n.t(itemNature === ItemNature.REMEDY ? "app:inventoryActions.remedyTaken" : "app:inventoryActions.drunk"),
		sound: "flask",
		subtitle: drinkDetails(packet),
		...unit ? { value: gain(effectAmount(itemNature, value), unit) } : {},
		...remedyIcon ? { icon: remedyIcon } : {}
	};
}

type OutcomeOf<Kind extends Outcome["kind"]> = Extract<Outcome, { kind: Kind }>;

function saleToast({
	price, item, moneyBlessingBonus
}: OutcomeOf<"sale">["packet"]): OutcomeToast {
	return price > 0
		? {
			unit: "money", title: i18n.t("app:inventoryActions.sold"), subtitle: withBlessing(itemDisplayName(item), moneyBlessingBonus), value: gain(formatNumber(price), "money"), sound: "purse"
		}
		: {
			unit: NO_GAIN_UNIT, title: i18n.t("app:inventoryActions.destroyed"), subtitle: itemDisplayName(item)
		};
}

function foundToast({ item }: OutcomeOf<"found">["packet"]): OutcomeToast {
	const iconPath = itemIconPath(item);
	return {
		unit: NO_GAIN_UNIT,
		title: i18n.t("app:inventoryActions.found"),
		sound: soundOfFoundItem(item.rarity),
		subtitle: i18n.t("app:inventoryActions.foundDetails", {
			item: itemDisplayName(item), details: inventoryItemDetails(item)
		}),
		...iconPath ? { icon: AppIcons.getIconOrNull(iconPath) ?? undefined } : {}
	};
}

/** The item now worn, and what the swap changed when it replaced another. */
function equippedToast({
	item, replaced
}: OutcomeOf<"equipped">["packet"]): OutcomeToast {
	const iconPath = itemIconPath(item);
	const gap = itemGap(item, replaced);
	return {
		unit: NO_GAIN_UNIT,
		title: i18n.t("app:inventoryActions.equipped", { item: itemDisplayName(item) }),
		subtitle: gap === "" ? i18n.t("app:inventoryActions.sameStats") : gap ?? inventoryItemDetails(item),
		...iconPath ? { icon: AppIcons.getIconOrNull(iconPath) ?? undefined } : {}
	};
}

function cooldownToast({
	lastDailyTimestamp, cooldownHours
}: OutcomeOf<"cooldown">["packet"]): OutcomeToast {
	const availableAt = lastDailyTimestamp + cooldownHours * MILLISECONDS_PER_HOUR;
	return {
		unit: WAITING_UNIT,
		title: i18n.t("app:dailyBonus.cooldown"),
		subtitle: i18n.t("app:dailyBonus.availableIn", { time: formatDurationMinutes((availableAt - Date.now()) / MILLISECONDS_PER_MINUTE) })
	};
}

function dailyToast({
	itemNature, value, moneyBlessingBonus
}: OutcomeOf<"daily">["packet"]): OutcomeToast {
	const unit = natureUnit(itemNature);
	return {
		unit: unit ?? NO_GAIN_UNIT,
		title: i18n.t("app:dailyBonus.received"),
		sound: unit === "money" ? "purse" : "success",
		subtitle: withBlessing(itemEffect(itemNature, value), moneyBlessingBonus),
		...unit ? { value: gain(effectAmount(itemNature, value), unit) } : {}
	};
}

function outcomeToast(outcome: Outcome): OutcomeToast {
	switch (outcome.kind) {
		case "sale": return saleToast(outcome.packet);
		case "refused": return refusedToast(outcome.packet);
		case "found": return foundToast(outcome.packet);
		case "equipped": return equippedToast(outcome.packet);
		case "cooldown": return cooldownToast(outcome.packet);
		case "drink": return drinkToast(outcome.packet);
		case "uselessRemedy": return {
			unit: NO_GAIN_UNIT, title: i18n.t("app:inventoryActions.uselessRemedyTitle"), subtitle: i18n.t("app:inventoryActions.uselessRemedy")
		};
		default: return dailyToast(outcome.packet);
	}
}

/** What an inventory action just did, said in passing rather than in a window the player must close. */
export function InventoryOutcome({
	outcome, onContinue
}: {
	outcome: Outcome; onContinue: () => void;
}): ReactNode {
	const toast = outcomeToast(outcome);
	return <Toast
		emblem={toast.icon ? <TwemojiIcon emoji={toast.icon} size={EMBLEM_SIZE} /> : <UnitIcon unit={toast.unit} size={EMBLEM_SIZE} />}
		title={toast.title}
		subtitle={toast.subtitle}
		{...toast.value ? { value: toast.value } : {}}
		{...toast.sound ? { sound: toast.sound } : {}}
		onDismiss={onContinue}
	/>;
}
