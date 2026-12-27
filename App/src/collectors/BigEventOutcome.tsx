import { ReactNode } from "react";
import {
	ReportBigEventFightResultRes, ReportBigEventResultRes
} from "ws-packets/src/fromServer/report/ReportBigEventResultRes";
import { MaterialQuantity } from "ws-packets/src/objects/MaterialQuantity";
import { PLAYER_EFFECTS } from "ws-packets/src/objects/PlayerUtility";
import { AppIcons } from "@/src/AppIcons";
import { EventOutcomeScreen } from "@/src/collectors/EventOutcomeScreen";
import { TimeUpNotice } from "@/src/collectors/TimeUpNotice";
import { AffectionNoticeCard } from "@/src/components/Affection";
import {
	Effect, EFFECT_TONES
} from "@/src/design/Sections";
import { extraDamageStory } from "@/src/display/Affections";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import {
	amountEffect, gainEffect, lossEffect, lostAmountEffect, moneyEffects, presentEffects
} from "@/src/display/OutcomeEffects";
import { joinParagraphs } from "@/src/display/Paragraphs";
import { capitalized } from "@/src/display/Affections";
import { karmaReputation } from "@/src/display/SmallEventTexts";
import { i18n } from "@/src/translations/i18n";

type EventOutcome = ReportBigEventResultRes | ReportBigEventFightResultRes;

function outcomeIcon(outcome: ReportBigEventResultRes): string | undefined {
	const base = `events.${outcome.eventId}.${outcome.possibilityId}`;
	return AppIcons.getIconOrNull(`${base}.${outcome.outcomeId}`)
		?? AppIcons.getIconOrNull(base)
		?? AppIcons.getIconOrNull(`events.${outcome.eventId}.end.${outcome.outcomeId}`)
		?? undefined;
}

function field(name: string): string {
	return i18n.t(`app:adventure.event.fields.${name}`);
}

/** The alteration an event inflicts, worn by its own emoji when the asset pack has one. */
function alterationEffect(effect: {
	name: string; time: number;
}): Effect {
	const emoji = AppIcons.getIconOrNull(`effects.${effect.name}`);
	return lossEffect(field("timeLost"), formatDurationMinutes(effect.time), emoji ? { emoji } : { unit: "time" });
}

/** The bond with the pet and the karma never tell their value, only which way they moved. */
function trendEffect(name: string, change: number | undefined, unit: string, lostUnit = unit): Effect | null {
	if (!change) {
		return null;
	}
	return change > 0
		? gainEffect(field(name), field(`${name}Up`), { unit })
		: lossEffect(field(name), field(`${name}Down`), { unit: lostUnit });
}

/** The way the karma moved, and what people think of the player since: the words of Discord, on a line of their own. */
function karmaEffect(outcome: ReportBigEventResultRes): Effect | null {
	const trend = trendEffect("karma", outcome.karma, "karma");
	const reputation = karmaReputation(outcome);
	return trend && reputation
		? {
			...trend, value: capitalized(`${trend.value}${i18n.t("commands:report.karmaReputation", { reputation })}`)
		}
		: trend;
}

function materialEffect({
	materialId, quantity
}: MaterialQuantity): Effect | null {
	const change = amountEffect(i18n.t(`models:materials.${materialId}`), quantity);
	const emoji = AppIcons.getIconOrNull(`materials.${materialId}`);
	return change && emoji
		? {
			...change, emoji
		}
		: change;
}

/** What an outcome and the fight it may start both change. An affection is told by its own card instead. */
function commonChanges(outcome: EventOutcome): (Effect | null)[] {
	return [
		amountEffect(field("experience"), outcome.experience, { gain: "xp" }),
		...moneyEffects(field("money"), outcome.money, outcome.moneyBlessingBonus),
		amountEffect(field("health"), outcome.health, {
			gain: "health", loss: "lostHealth"
		}),
		outcome.effect === undefined || outcome.affectionNotice ? null : alterationEffect(outcome.effect)
	];
}

function outcomeChanges(outcome: ReportBigEventResultRes): Effect[] {
	return presentEffects([
		amountEffect(field("points"), outcome.score, { gain: "score" }),
		...commonChanges(outcome),
		amountEffect(field("energy"), outcome.energy, { gain: "energy" }),
		amountEffect(field("gems"), outcome.gems, { gain: "gem" }),
		amountEffect(field("tokens"), outcome.tokens, { gain: "token" }),
		trendEffect("petLove", outcome.petLove, "petLove", "lostPetLove"),
		karmaEffect(outcome),
		...outcome.materials?.map(materialEffect) ?? []
	]);
}

function debtStory(outcome: EventOutcome): string | false {
	return outcome.debtNowRepayable === true && i18n.t("commands:report.debt.nowRepayable");
}

function OutcomeNotice({ outcome }: { outcome: EventOutcome }): ReactNode {
	return outcome.affectionNotice ? <AffectionNoticeCard notice={outcome.affectionNotice} /> : null;
}

/** The story, followed by the emoji of the alteration it inflicted; being occupied only costs time and has none. */
function storyWithAlteration(story: string, outcome: EventOutcome): string {
	const alteration = outcome.effect && outcome.effect.name !== PLAYER_EFFECTS.OCCUPIED ? AppIcons.getIconOrNull(`effects.${outcome.effect.name}`) : null;
	return alteration ? `${story} ${alteration}` : story;
}

/**
 * The end of the story the player just took part in, told as Discord tells it: the outcome the game
 * wrote, followed by the emoji of the alteration it inflicted, and what it cost or brought.
 */
export function BigEventOutcome({
	outcome, onContinue
}: {
	outcome: ReportBigEventResultRes;
	onContinue: () => void;
}): ReactNode {
	const story = i18n.t(`events:${outcome.eventId}.possibilities.${outcome.possibilityId}.outcomes.${outcome.outcomeId}`);
	return <EventOutcomeScreen
		emoji={outcomeIcon(outcome)}
		notice={<TimeUpNotice possibilityId={outcome.possibilityId} drawnAtRandom={Boolean(outcome.randomChoiceAffectionId)} />}
		story={joinParagraphs([
			outcome.randomChoiceAffectionId && i18n.t(`commands:report.randomChoice.${outcome.randomChoiceAffectionId}`),
			storyWithAlteration(story, outcome),
			extraDamageStory(outcome.extraDamage),
			debtStory(outcome)
		])}
		effects={outcomeChanges(outcome)}
		continueLabel={i18n.t("app:adventure.event.continue")}
		onContinue={onContinue}
	><OutcomeNotice outcome={outcome} /></EventOutcomeScreen>;
}

/** How the fight an event started ended, once the player leaves the battlefield. */
export function BigEventFightOutcome({
	outcome, onContinue
}: {
	outcome: ReportBigEventFightResultRes;
	onContinue: () => void;
}): ReactNode {
	const story = i18n.t(`events:${outcome.eventId}.possibilities.${outcome.possibilityId}.fights.${outcome.outcomeId}.${outcome.won ? "won" : "lost"}`);
	const verdict: Effect = {
		label: i18n.t(`models:monsters.${outcome.monsterId}.name`),
		value: i18n.t(outcome.won ? "app:arena.victory" : "app:arena.defeat"),
		tone: outcome.won ? EFFECT_TONES.GAIN : EFFECT_TONES.LOSS
	};
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull(`monsters.${outcome.monsterId}`) ?? undefined}
		notice={<TimeUpNotice possibilityId={outcome.possibilityId} />}
		story={joinParagraphs([
			outcome.fledAffectionId && i18n.t("commands:report.fledFight", { affectionId: outcome.fledAffectionId }),
			storyWithAlteration(story, outcome),
			extraDamageStory(outcome.extraDamage),
			debtStory(outcome)
		])}
		effects={presentEffects([
			verdict,
			lostAmountEffect(field("points"), outcome.lostScore ?? 0, "score"),
			...commonChanges(outcome)
		])}
		continueLabel={i18n.t("app:adventure.event.continue")}
		onContinue={onContinue}
	><OutcomeNotice outcome={outcome} /></EventOutcomeScreen>;
}
