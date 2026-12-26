import { ReactNode } from "react";
import {
	SetOffReq, WakeUpReq
} from "ws-packets/src/fromClient/ActivityExitReq";
import {
	ACTIVITY_EXIT_OUTCOMES, ActivityExitOutcome
} from "ws-packets/src/fromServer/report/ActivityExitRes";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import {
	SetOffCost, WakeUpOffer
} from "ws-packets/src/objects/Affection";
import { AppIcons } from "@/src/AppIcons";
import {
	ActionBanner, Refusal
} from "@/src/design/Sections";
import { Footprints } from "@/src/design/FightIcons";
import { AffectionNoticeCard } from "@/src/components/Affection";
import { EventOutcomeScreen } from "@/src/collectors/EventOutcomeScreen";
import {
	affectionName, affectionTimeLeft, extraDamageStory, healthShareStory
} from "@/src/display/Affections";
import {
	formatDurationMinutes, MILLISECONDS_PER_MINUTE
} from "@/src/display/ItemEffects";
import {
	amountEffect, infoEffect, lostAmountEffect, presentEffects
} from "@/src/display/OutcomeEffects";
import { joinParagraphs } from "@/src/display/Paragraphs";
import { useActivityExit } from "@/src/store/useReportActions";
import {
	CLOCK_INTERVALS, useCurrentTime
} from "@/src/store/useCurrentTime";
import { i18n } from "@/src/translations/i18n";

function lasting(milliseconds: number): string {
	return formatDurationMinutes(milliseconds / MILLISECONDS_PER_MINUTE);
}

function wakeUpPrice({
	tiredDuration, prolongedAffection
}: WakeUpOffer): string {
	return prolongedAffection
		? i18n.t("app:adventure.exits.prolongs", {
			affection: affectionName(prolongedAffection.id), time: lasting(prolongedAffection.extension)
		})
		: i18n.t("app:adventure.exits.wakeUpPrice", { time: lasting(tiredDuration) });
}

function setOffPrice({
	healthCost, prolongedAffection
}: SetOffCost): string {
	return prolongedAffection
		? i18n.t("app:adventure.exits.setOffProlongs", {
			health: healthCost, affection: affectionName(prolongedAffection.id), time: lasting(prolongedAffection.extension)
		})
		: i18n.t("app:adventure.exits.setOffPrice", { health: healthCost });
}

/** Ways out of a sleep or a rest before its end: each says what it costs, and takes the player back on the road. */
export function ActivityExits({
	packet, quiet
}: {
	packet: ReportTravelSummaryRes;

	/** The report has something better to do first. */
	quiet: boolean;
}): ReactNode {
	const {
		submit, pending, message
	} = useActivityExit();
	const {
		wakeUp, setOff
	} = packet;
	if (!wakeUp && !setOff) {
		return null;
	}
	return <>
		{wakeUp
			? <ActionBanner
				icon={Footprints}
				emoji={AppIcons.getIcon("effects.tired")}
				label={i18n.t("models:alterations.exits.forcedWake")}
				detail={wakeUpPrice(wakeUp)}
				pending={pending}
				quiet={quiet}
				onPress={(): void => {
					submit(WakeUpReq).catch(console.error);
				}}
				testID="wake-up"
			/>
			: null}
		{setOff
			? <ActionBanner
				icon={Footprints}
				emoji={AppIcons.getIcon("effects.slow")}
				label={i18n.t("models:alterations.exits.setOff")}
				{...setOff.canSetOff
					? { detail: setOffPrice(setOff) }
					: { lock: { reason: i18n.t("app:adventure.exits.tooWeak", { health: setOff.healthCost }) } }}
				pending={pending}
				quiet={quiet || Boolean(wakeUp)}
				onPress={(): void => {
					submit(SetOffReq).catch(console.error);
				}}
				testID="set-off"
			/>
			: null}
		{message ? <Refusal>{message}</Refusal> : null}
	</>;
}

export type ActivityLeft = Extract<ActivityExitOutcome, {
	type: typeof ACTIVITY_EXIT_OUTCOMES.WOKE_UP | typeof ACTIVITY_EXIT_OUTCOMES.SET_OFF;
}>;

function exitStory(outcome: ActivityLeft): string {
	return outcome.type === ACTIVITY_EXIT_OUTCOMES.WOKE_UP
		? joinParagraphs([i18n.t("commands:report.wakeUpDescription"), outcome.healthAffectionShare && healthShareStory(outcome.healthAffectionShare)])
		: joinParagraphs([i18n.t("app:adventure.exits.setOffStory"), extraDamageStory(outcome.extraDamage)]);
}

/** Back on the road before its time: what it cost, and the affection that comes along. */
export function ActivityExitOutcomeScreen({
	outcome, onContinue
}: {
	outcome: ActivityLeft; onContinue: () => void;
}): ReactNode {
	const currentTime = useCurrentTime(CLOCK_INTERVALS.MINUTE_MS);
	const health = i18n.t("app:adventure.event.fields.health");
	const wokeUp = outcome.type === ACTIVITY_EXIT_OUTCOMES.WOKE_UP;
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull(wokeUp ? "effects.tired" : "effects.slow") ?? undefined}
		story={exitStory(outcome)}
		effects={presentEffects([
			wokeUp
				? amountEffect(health, outcome.healthRecovered ?? 0, { gain: "health" })
				: lostAmountEffect(health, outcome.healthLost, "lostHealth"),
			outcome.affectionNotice ? null : infoEffect(affectionName(outcome.affection.id), affectionTimeLeft(outcome.affection, currentTime))
		])}
		continueLabel={i18n.t("app:adventure.event.continue")}
		onContinue={onContinue}
	>
		{outcome.affectionNotice ? <AffectionNoticeCard notice={outcome.affectionNotice} /> : null}
	</EventOutcomeScreen>;
}
