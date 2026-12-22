import { ReactNode } from "react";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import {
	HEALTH_ALERTS, HealthAlert
} from "ws-packets/src/objects/Affection";
import { StoryNote } from "@/src/design/Primitives";
import { joinLines } from "@/src/display/Paragraphs";
import { i18n } from "@/src/translations/i18n";

const HEALS = [
	"potion",
	"inn",
	"homeBed"
] as const satisfies readonly (keyof NonNullable<HealthAlert["heals"]>)[];

/** Why the player should heal before going further, and the heals in reach: the inn and the bed are those of the destination. */
function healthAlertStory(alert: HealthAlert, mapLocationId: number, inDebt: boolean): string {
	if (alert.alert === HEALTH_ALERTS.ONE_HIT) {
		return i18n.t("commands:report.healthAlert.oneHit");
	}
	const heals = HEALS.filter(heal => alert.heals?.[heal]).map(heal => `• ${i18n.t(`commands:report.healthAlert.heals.${heal}`, { mapLocationId })}`);
	return joinLines([
		i18n.t("commands:report.healthAlert.lowHealthTitle"),
		heals.length > 0
			? i18n.t("commands:report.healthAlert.lowHealthWithHeals", { heals: heals.join("\n") })
			: i18n.t(`commands:report.healthAlert.${inDebt ? "lowHealthWithoutHealsInDebt" : "lowHealthWithoutHeals"}`)
	]);
}

/** What the player should mind on the road: a death that threatens, and the debt a former one left. */
export function DeathThreats({ packet }: { packet: ReportTravelSummaryRes }): ReactNode {
	const {
		healthAlert, debt, debtShortfall = debt, endMap
	} = packet;
	return <>
		{healthAlert ? <StoryNote>{healthAlertStory(healthAlert, endMap.id, Boolean(debt))}</StoryNote> : null}
		{debt
			? <StoryNote>{i18n.t(`commands:report.debt.${debtShortfall === 0 ? "enough" : "description"}`, {
				debt, missing: debtShortfall
			})}</StoryNote>
			: null}
	</>;
}
