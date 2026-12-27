import { ReactNode } from "react";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import {
	HEALTH_ALERTS, HealthAlert
} from "ws-packets/src/objects/Affection";
import {
	Notice, NOTICE_TONES
} from "@/src/design/Sections";
import { joinLines } from "@/src/display/Paragraphs";
import { i18n } from "@/src/translations/i18n";

const HEALS = [
	"potion",
	"inn",
	"homeBed"
] as const satisfies readonly (keyof NonNullable<HealthAlert["heals"]>)[];

/** The heals in reach, one by line: the inn and the bed are those of the destination. */
function healsInReach(alert: HealthAlert, mapLocationId: number): string[] {
	return HEALS.filter(heal => alert.heals?.[heal]).map(heal => `• ${i18n.t(`commands:report.healthAlert.heals.${heal}`, { mapLocationId })}`);
}

function oneHitStory(alert: HealthAlert, mapLocationId: number): string {
	const heals = healsInReach(alert, mapLocationId);
	return joinLines([
		i18n.t("commands:report.healthAlert.oneHit"),
		...heals.length > 0 ? [i18n.t("app:adventure.healsInReach"), ...heals] : []
	]);
}

/** Where the boat back to the continent leaves from: past it, the next stop has an inn again. */
const ISLAND_EXIT_TYPE = "pveExit";

/** What to do with no heal in reach. The island has neither town nor inn, whatever the player owes. */
function healLater(inDebt: boolean, onIsland: boolean): string {
	if (onIsland) {
		return i18n.t("app:adventure.lowHealthOnIsland");
	}
	return i18n.t(`commands:report.healthAlert.${inDebt ? "lowHealthWithoutHealsInDebt" : "lowHealthWithoutHeals"}`);
}

/** Why the player should heal before going further, and how. */
function healthAlertStory(alert: HealthAlert, {
	startMap, endMap, debt, energy
}: ReportTravelSummaryRes): string {
	const heals = healsInReach(alert, endMap.id);
	return heals.length > 0
		? i18n.t("commands:report.healthAlert.lowHealthWithHeals", { heals: heals.join("\n") })
		: healLater(Boolean(debt), energy.show && startMap.type !== ISLAND_EXIT_TYPE);
}

/** A death that threatens, told before the player decides to go on. */
export function DeathThreat({ packet }: { packet: ReportTravelSummaryRes }): ReactNode {
	const {
		healthAlert, endMap
	} = packet;
	if (!healthAlert) {
		return null;
	}
	const oneHit = healthAlert.alert === HEALTH_ALERTS.ONE_HIT;
	return <Notice
		tone={NOTICE_TONES.DANGER}
		title={i18n.t(`commands:report.healthAlert.${oneHit ? "oneHitTitle" : "lowHealthTitle"}`)}
		testID="health-alert"
	>{oneHit ? oneHitStory(healthAlert, endMap.id) : healthAlertStory(healthAlert, packet)}</Notice>;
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
