import { ReactNode } from "react";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import {
	HEALTH_ALERTS, HealthAlert
} from "ws-packets/src/objects/Affection";
import {
	Notice, NOTICE_TONES
} from "@/src/design/Sections";
import { i18n } from "@/src/translations/i18n";

const HEALS = [
	"potion",
	"inn",
	"homeBed"
] as const satisfies readonly (keyof NonNullable<HealthAlert["heals"]>)[];

/** Why the player should heal before going further, and the heals in reach: the inn and the bed are those of the destination. */
function healthAlertStory(alert: HealthAlert, mapLocationId: number, inDebt: boolean): string {
	const heals = HEALS.filter(heal => alert.heals?.[heal]).map(heal => `• ${i18n.t(`commands:report.healthAlert.heals.${heal}`, { mapLocationId })}`);
	return heals.length > 0
		? i18n.t("commands:report.healthAlert.lowHealthWithHeals", { heals: heals.join("\n") })
		: i18n.t(`commands:report.healthAlert.${inDebt ? "lowHealthWithoutHealsInDebt" : "lowHealthWithoutHeals"}`);
}

/** A death that threatens, told before the player decides to go on. */
export function DeathThreat({ packet }: { packet: ReportTravelSummaryRes }): ReactNode {
	const {
		healthAlert, debt, endMap
	} = packet;
	if (!healthAlert) {
		return null;
	}
	const oneHit = healthAlert.alert === HEALTH_ALERTS.ONE_HIT;
	return <Notice
		tone={NOTICE_TONES.DANGER}
		title={i18n.t(`commands:report.healthAlert.${oneHit ? "oneHitTitle" : "lowHealthTitle"}`)}
		testID="health-alert"
	>{oneHit ? i18n.t("commands:report.healthAlert.oneHit") : healthAlertStory(healthAlert, endMap.id, Boolean(debt))}</Notice>;
}

/** What a former death still costs: coins frozen until the notary is paid. */
export function DebtNotice({ packet }: { packet: ReportTravelSummaryRes }): ReactNode {
	const {
		debt, debtShortfall = debt
	} = packet;
	return debt
		? <Notice tone={NOTICE_TONES.WARNING} title={i18n.t("commands:report.debt.title")} testID="debt-notice">{i18n.t(`commands:report.debt.${debtShortfall === 0 ? "enough" : "description"}`, {
			debt, missing: debtShortfall
		})}</Notice>
		: null;
}
