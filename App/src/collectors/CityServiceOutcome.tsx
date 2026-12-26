import { ReactNode } from "react";
import {
	CITY_SERVICE_OUTCOMES, CityServiceOutcome as Outcome, CityServiceRes
} from "ws-packets/src/fromServer/report/CityServiceRes";
import { AppIcons } from "@/src/AppIcons";
import { BottomSheet } from "@/src/design/BottomSheet";
import { Check } from "@/src/design/FightIcons";
import {
	ActionBanner, JournalEntry, Toast
} from "@/src/design/Sections";
import { Story } from "@/src/design/Story";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { CureEmblem } from "@/src/components/CureEmblem";
import {
	affectionIcon, affectionName
} from "@/src/display/Affections";
import { joinParagraphs } from "@/src/display/Paragraphs";
import { formatMoney } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

const EMBLEM_SIZE = 22;

type ServiceToast = {
	icon: string; title: string; subtitle: string;
};

function serviceToast(outcome: Exclude<Outcome, { type: typeof CITY_SERVICE_OUTCOMES.VEIL_SET }>): ServiceToast {
	switch (outcome.type) {
		case CITY_SERVICE_OUTCOMES.DOCTOR:
			return {
				icon: "affectionSheet.heal",
				title: i18n.t("app:city.care.healed"),
				subtitle: i18n.t("app:city.care.paid", { price: formatMoney(outcome.moneySpent) })
			};
		case CITY_SERVICE_OUTCOMES.DEBT_REPAID:
			return {
				icon: "city.apartmentNotary.repayDebt",
				title: i18n.t(outcome.debt === 0 ? "app:city.debt.settled" : "app:city.debt.partlyRepaid", { repaid: formatMoney(outcome.repaid) }),
				subtitle: outcome.debt === 0 ? i18n.t("app:city.debt.unfrozen") : i18n.t("app:city.debt.left", { debt: formatMoney(outcome.debt) })
			};
		case CITY_SERVICE_OUTCOMES.ENCHANTED:
			return {
				icon: `enchantmentTypes.${outcome.enchantmentType}`, title: i18n.t("app:city.care.enchanted"), subtitle: i18n.t(`items:enchantments.${outcome.enchantmentId}`)
			};
		case CITY_SERVICE_OUTCOMES.OFFER_CHANGED:
			return {
				icon: "collectors.warning", title: i18n.t("app:city.care.offerChanged"), subtitle: i18n.t("app:city.care.nothingSpent")
			};
		default:
			return {
				icon: "collectors.warning", title: i18n.t("app:city.care.inventoryFull"), subtitle: i18n.t("app:city.care.nothingSpent")
			};
	}
}

/** The doctor's cure plays on the affection it takes away; a mere check of the health only gets a word in passing. */
function Cured({
	outcome: {
		health, moneySpent
	}, affectionId, onContinue
}: {
	outcome: Extract<Outcome, { type: typeof CITY_SERVICE_OUTCOMES.DOCTOR }>; affectionId: string; onContinue: () => void;
}): ReactNode {
	return <BottomSheet onClose={onContinue}>
		<JournalEntry
			plain
			emblem={<CureEmblem cure={{
				from: affectionIcon(affectionId) ?? AppIcons.getIcon("affectionSheet.heal"), onDone: (): void => undefined
			}} />}
			title={i18n.t("commands:doctor.title")}
			effects={[]}
		>
			<Story>{joinParagraphs([
				i18n.t("commands:doctor.result", {
					health, price: moneySpent
				}),
				i18n.t("commands:doctor.cured", { affection: affectionName(affectionId) })
			])}</Story>
		</JournalEntry>
		<ActionBanner icon={Check} label={i18n.t("app:common.continue")} onPress={onContinue} />
	</BottomSheet>;
}

/** The crystals of the veil are set once in a character's life: the craftsman's scene is worth reading. */
function VeilSet({
	price, onContinue
}: {
	price: number; onContinue: () => void;
}): ReactNode {
	return <BottomSheet onClose={onContinue}>
		<JournalEntry
			plain
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("expedition.veilTalisman")} size={Theme.dimensions.headerIcon} />}
			title={i18n.t("app:city.labels.royalBlacksmith")}
			effects={[]}
		>
			<Story>{i18n.t("commands:report.city.royalBlacksmith.veilSettingSuccess", { price })}</Story>
		</JournalEntry>
		<ActionBanner icon={Check} label={i18n.t("app:common.continue")} onPress={onContinue} />
	</BottomSheet>;
}

export function CityServiceOutcome({
	outcome: { outcome }, onContinue
}: {
	outcome: CityServiceRes; onContinue: () => void;
}): ReactNode {
	if (outcome.type === CITY_SERVICE_OUTCOMES.VEIL_SET) {
		return <VeilSet price={outcome.price} onContinue={onContinue} />;
	}
	if (outcome.type === CITY_SERVICE_OUTCOMES.DOCTOR && outcome.curedAffectionId) {
		return <Cured outcome={outcome} affectionId={outcome.curedAffectionId} onContinue={onContinue} />;
	}
	const {
		icon, title, subtitle
	} = serviceToast(outcome);
	return <Toast emblem={<TwemojiIcon emoji={AppIcons.getIcon(icon)} size={EMBLEM_SIZE} />} title={title} subtitle={subtitle} onDismiss={onContinue} />;
}
