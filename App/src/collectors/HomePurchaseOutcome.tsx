import { ReactNode } from "react";
import {
	HOME_PURCHASES, HomePurchaseRes
} from "ws-packets/src/fromServer/home/HomePurchaseRes";
import { apartmentBenefits } from "@/src/collectors/ApartmentBenefits";
import { firstHomeBenefits } from "@/src/collectors/FirstHomeBenefits";
import {
	Benefit, Benefits
} from "@/src/components/Benefits";
import { CelebrationModal } from "@/src/components/UnlockCelebration";
import { ActionBanner } from "@/src/design/Sections";
import { Check } from "@/src/design/FightIcons";
import { formatMoney } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";
import { PromisedHome } from "@/src/store/PromisedHome";
import { HomePurchase } from "@/src/store/useHomePurchaseOutcome";

function purchaseIcon(outcome: HomePurchaseRes): string {
	return outcome.purchase === HOME_PURCHASES.APARTMENT ? "city.apartmentNotary.menu" : `city.home.${outcome.homeLevel}`;
}

function purchaseTitle(outcome: HomePurchaseRes): string {
	return outcome.purchase === HOME_PURCHASES.APARTMENT
		? i18n.t(`models:map_locations.${outcome.mapLocationId}.name`)
		: i18n.t("app:city.purchases.homeLevel", { level: outcome.homeLevel });
}

function purchaseBenefits(outcome: HomePurchaseRes, home: PromisedHome | undefined): Benefit[] {
	if (outcome.purchase === HOME_PURCHASES.APARTMENT) {
		return apartmentBenefits(Boolean(outcome.isRented), {
			price: outcome.cost, ...home ? { home } : {}
		});
	}
	return outcome.purchase === HOME_PURCHASES.HOME ? firstHomeBenefits() : [];
}

/** A new roof is a moment of its own, celebrated like a new class; an apartment shows the role it takes. */
export function HomePurchaseOutcome({
	outcome: {
		packet: outcome, home
	}, onContinue
}: {
	outcome: HomePurchase; onContinue: () => void;
}): ReactNode {
	const apartment = outcome.purchase === HOME_PURCHASES.APARTMENT;
	const benefits = purchaseBenefits(outcome, home);
	return <CelebrationModal
		onClose={onContinue}
		icon={purchaseIcon(outcome)}
		eyebrow={i18n.t(`app:city.purchases.${apartment && outcome.isRented ? "apartmentRented" : outcome.purchase}`)}
		title={purchaseTitle(outcome)}
		description={i18n.t("app:city.purchases.cost", { cost: formatMoney(outcome.cost) })}
		testID="home-purchased"
	>
		{benefits.length > 0 ? <Benefits items={benefits} /> : null}
		<ActionBanner icon={Check} label={i18n.t("app:common.continue")} onPress={onContinue} />
	</CelebrationModal>;
}
