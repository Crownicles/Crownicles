import {
	ReactNode, useMemo, useState
} from "react";
import {
	SmallEventResultData, SmallEventResultRes
} from "ws-packets/src/fromServer/smallEvents/SmallEventResultRes";
import { AppIcons } from "@/src/AppIcons";
import { EventOutcomeScreen } from "@/src/collectors/EventOutcomeScreen";
import { formatNumber } from "@/src/display/Amounts";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import { materialName } from "@/src/display/Resources";
import {
	amountEffect, gainEffect, lossEffect, lostAmountEffect, moneyEffects, presentEffects
} from "@/src/display/OutcomeEffects";
import {
	smallEventIcon, smallEventKey, smallEventStory, spaceResultStory, spaceSkyWatchingStory
} from "@/src/display/SmallEventStories";
import type { Effect } from "@/src/design/Sections";
import { i18n } from "@/src/translations/i18n";

type EffectsBuilder = (data: SmallEventResultData) => (Effect | null)[];

function num(data: SmallEventResultData, key: string): number {
	const value = data[key];
	return typeof value === "number" ? value : 0;
}

function field(key: string): string {
	return i18n.t(`app:adventure.event.fields.${key}`);
}

function alteration(effectId: unknown): Effect | null {
	if (typeof effectId !== "string") {
		return null;
	}
	const emoji = AppIcons.getIconOrNull(`effects.${effectId}`);
	return lossEffect(i18n.t("app:adventure.witch.fields.effect"), i18n.t(`error:effects.${effectId}.self`), emoji ? { emoji } : {});
}

function timeLost(minutes: number): Effect | null {
	return minutes > 0 ? lossEffect(field("timeLost"), formatDurationMinutes(minutes), { unit: "time" }) : null;
}

const BIG_BAD_EFFECTS: Record<string, EffectsBuilder> = {
	LIFE_LOSS: data => [lostAmountEffect(field("health"), num(data, "lifeLost"), "lostHealth")],
	ALTERATION: data => [alteration(data.effectId)],
	MONEY_LOSS: data => [lostAmountEffect(field("money"), num(data, "moneyLost"), "lostMoney")]
};

const SMALL_BAD_EFFECTS: Record<string, EffectsBuilder> = {
	healthLost: data => [lostAmountEffect(field("health"), num(data, "amount"), "lostHealth")],
	moneyLost: data => [lostAmountEffect(field("money"), num(data, "amount"), "lostMoney")],
	timeLost: data => [timeLost(num(data, "amount"))]
};

/** Stories already telling their own reward only leave out the coins a blessing added to it. */
function blessingEffect(data: SmallEventResultData): (Effect | null)[] {
	return moneyEffects(field("money"), num(data, "moneyBlessingBonus"), num(data, "moneyBlessingBonus"));
}

function consolationTokens(data: SmallEventResultData): number {
	const { levelTooLow } = data;
	return typeof levelTooLow === "object" && levelTooLow !== null && !Array.isArray(levelTooLow) ? num(levelTooLow, "tokens") : 0;
}

/** What each automatic small event did to the player, read from the fields its own packet defines. */
const EFFECTS: Record<string, EffectsBuilder> = {
	advanceTime: data => [gainEffect(i18n.t("app:adventure.automaticResults.fields.timeGained"), formatDurationMinutes(num(data, "amount")), { unit: "timeGain" })],
	bigBad: data => BIG_BAD_EFFECTS[String(data.kind)]?.(data) ?? [],
	smallBad: data => SMALL_BAD_EFFECTS[String(data.issue)]?.(data) ?? [],
	dwarfPetFan: data => data.isGemReward === true
		? [amountEffect(field("gems"), num(data, "amount"), { gain: "gem" })]
		: moneyEffects(field("money"), num(data, "amount"), num(data, "moneyBlessingBonus")),
	class: blessingEffect,
	pet: blessingEffect,
	ultimateFoodMerchant: blessingEffect,
	outcomeTimeGain: data => [gainEffect(i18n.t("app:adventure.automaticResults.fields.timeGained"), formatDurationMinutes(num(data, "amount")), { unit: "timeGain" })],
	arenaVeteran: data => [amountEffect(field("tokens"), consolationTokens(data), { gain: "token" })],
	expeditionAdvice: data => [
		amountEffect(field("points"), num(data, "bonusPoints"), { gain: "score" }),
		...moneyEffects(field("money"), num(data, "bonusMoney"), num(data, "moneyBlessingBonus")),
		data.consolationTokenGiven === true ? amountEffect(field("tokens"), num(data, "consolationTokensAmount"), { gain: "token" }) : null
	],
	findMaterial: data => [gainEffect(i18n.t("app:adventure.choiceResults.fields.material"), `${formatNumber(num(data, "quantity"))} × ${materialName(Number(data.materialId))}`)],
	winHealth: data => [amountEffect(field("health"), num(data, "amount"), { gain: "health" })],
	winPersonalXP: data => [amountEffect(field("experience"), num(data, "amount"), { gain: "xp" })],
	winGuildXP: data => [amountEffect(field("experience"), num(data, "amount"), { gain: "xp" })],
	winEnergyOnIsland: data => [amountEffect(field("energy"), num(data, "amount"), { gain: "energy" })]
};

type OutcomeProps = {
	outcome: SmallEventResultRes;
	onContinue: () => void;
};

const SPACE_EVENTS = {
	INITIAL: "SmallEventSpaceInitialPacket", RESULT: "SmallEventSpaceResultPacket"
} as const;

/** Core looks at the sky for a few seconds before answering: the search is shown meanwhile, then completed in place. */
function SkyWatchingOutcome({
	outcome, onContinue
}: OutcomeProps): ReactNode {
	const [skyWatching] = useState(spaceSkyWatchingStory);
	const searching = outcome.eventName === SPACE_EVENTS.INITIAL;
	const story = useMemo(
		() => searching ? skyWatching : spaceResultStory(outcome.data, skyWatching),
		[
			searching,
			skyWatching,
			outcome.data
		]
	);
	return <EventOutcomeScreen
		emoji={smallEventIcon(smallEventKey(outcome.eventName))}
		story={story}
		effects={[]}
		continueLabel={i18n.t("app:adventure.smallEvent.continue")}
		onContinue={onContinue}
		pending={searching}
	/>;
}

function ToldSmallEventOutcome({
	outcome, onContinue
}: OutcomeProps): ReactNode {
	const key = smallEventKey(outcome.eventName);
	const story = useMemo(
		() => smallEventStory(key, outcome.data) ?? i18n.t("app:adventure.automaticResults.description"),
		[key, outcome.data]
	);
	return <EventOutcomeScreen
		emoji={smallEventIcon(key)}
		story={story}
		effects={presentEffects(EFFECTS[key]?.(outcome.data) ?? [])}
		continueLabel={i18n.t("app:adventure.smallEvent.continue")}
		onContinue={onContinue}
	/>;
}

export function AutomaticSmallEventOutcome({
	outcome, onContinue
}: OutcomeProps): ReactNode {
	return outcome.eventName === SPACE_EVENTS.INITIAL || outcome.eventName === SPACE_EVENTS.RESULT
		? <SkyWatchingOutcome outcome={outcome} onContinue={onContinue} />
		: <ToldSmallEventOutcome outcome={outcome} onContinue={onContinue} />;
}
