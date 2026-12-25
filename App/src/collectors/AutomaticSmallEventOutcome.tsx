import {
	ReactNode, useEffect, useMemo, useState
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
	astronomerFindings, astronomerMeeting, astronomerSearch, skyRewardOf, smallEventIcon, smallEventKey, smallEventStory
} from "@/src/display/SmallEventStories";
import { skyRewardEffects } from "@/src/display/Sky";
import { joinParagraphs } from "@/src/display/Paragraphs";
import { MaterialQuantity } from "ws-packets/src/objects/MaterialQuantity";
import {
	Effect, EFFECT_TONES
} from "@/src/design/Sections";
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

function moneyGain(data: SmallEventResultData): (Effect | null)[] {
	return moneyEffects(field("money"), num(data, "amount"), num(data, "moneyBlessingBonus"));
}

function healthGain(data: SmallEventResultData): (Effect | null)[] {
	return [amountEffect(field("health"), num(data, "amount"), { gain: "health" })];
}

function timeGain(data: SmallEventResultData): (Effect | null)[] {
	return [gainEffect(i18n.t("app:adventure.automaticResults.fields.timeGained"), formatDurationMinutes(num(data, "amount")), { unit: "timeGain" })];
}

/** What the pet of the player did for them, or to them. */
const PET_EFFECTS: Record<string, EffectsBuilder> = {
	money: moneyGain,
	gainLife: healthGain,
	gainEnergy: data => [amountEffect(field("energy"), num(data, "amount"), { gain: "energy" })],
	points: data => [amountEffect(field("points"), num(data, "amount"), { gain: "score" })],
	gainTime: timeGain,
	loseLife: SMALL_BAD_EFFECTS.healthLost,
	loseMoney: SMALL_BAD_EFFECTS.moneyLost,
	loseTime: SMALL_BAD_EFFECTS.timeLost
};

const CLASS_EFFECTS: Record<string, EffectsBuilder> = {
	winMoney: moneyGain,
	winHealth: healthGain
};

function consolationTokens(data: SmallEventResultData): number {
	const { levelTooLow } = data;
	return typeof levelTooLow === "object" && levelTooLow !== null && !Array.isArray(levelTooLow) ? num(levelTooLow, "tokens") : 0;
}

/** The island pays the guild, or the lone traveller, and hurts only the player: the emoji Core sends tells which. */
const GUILD_ISLAND_EFFECTS: Record<string, EffectsBuilder> = {
	xp: data => data.surrounding === "solo"
		? [amountEffect(field("experience"), num(data, "amount"), { gain: "xp" })]
		: [amountEffect(i18n.t("app:battle.monsterReward.guildXp"), num(data, "amount"), { gain: "xp" })],
	guildPoint: data => [amountEffect(i18n.t("app:battle.monsterReward.guildPoints"), num(data, "amount"), { gain: "guildPoint" })],
	lostHealth: SMALL_BAD_EFFECTS.healthLost,
	lostMoney: SMALL_BAD_EFFECTS.moneyLost
};

function materialGain({
	materialId, quantity
}: MaterialQuantity): Effect {
	return gainEffect(materialName(materialId), `+${formatNumber(quantity)}`);
}

/** What each automatic small event did to the player, read from the fields its own packet defines. */
const EFFECTS: Record<string, EffectsBuilder> = {
	advanceTime: timeGain,
	bonusGuildPVEIsland: data => GUILD_ISLAND_EFFECTS[String(data.emoteKey)]?.(data) ?? [],
	bigBad: data => BIG_BAD_EFFECTS[String(data.kind)]?.(data) ?? [],
	smallBad: data => SMALL_BAD_EFFECTS[String(data.issue)]?.(data) ?? [],
	dwarfPetFan: data => data.isGemReward === true
		? [amountEffect(field("gems"), num(data, "amount"), { gain: "gem" })]
		: moneyGain(data),
	class: data => CLASS_EFFECTS[String(data.interactionName)]?.(data) ?? [],
	pet: data => PET_EFFECTS[String(data.interactionName)]?.(data) ?? [],
	petDropToken: () => [amountEffect(field("tokens"), 1, { gain: "token" })],
	ultimateFoodMerchant: data => data.interactionName === "money" ? moneyGain(data) : [],
	outcomeTimeGain: timeGain,
	arenaVeteran: data => [amountEffect(field("tokens"), consolationTokens(data), { gain: "token" })],
	expeditionAdvice: data => [
		amountEffect(field("points"), num(data, "bonusPoints"), { gain: "score" }),
		...moneyEffects(field("money"), num(data, "bonusMoney"), num(data, "moneyBlessingBonus")),
		data.consolationTokenGiven === true ? amountEffect(field("tokens"), num(data, "consolationTokensAmount"), { gain: "token" }) : null
	],
	crater: data => [...(data.loot as MaterialQuantity[]).map(materialGain), ...skyRewardEffects(skyRewardOf(data))],
	findMaterial: data => [
		materialGain({
			materialId: Number(data.materialId), quantity: num(data, "quantity")
		})
	],
	winHealth: healthGain,
	winPersonalXP: data => [amountEffect(field("experience"), num(data, "amount"), { gain: "xp" })],
	winGuildXP: data => [amountEffect(i18n.t("app:battle.monsterReward.guildXp"), num(data, "amount"), { gain: "xp" })],
	winEnergyOnIsland: data => [amountEffect(field("energy"), num(data, "amount"), { gain: "energy" })]
};

type OutcomeProps = {
	outcome: SmallEventResultRes;
	onContinue: () => void;
};

/** The telescope is a find like any other, named as the inventory will name it. */
function telescopeEffect(data: SmallEventResultData): Effect[] {
	return data.telescopeGiven === true
		? [
			{
				label: i18n.t("app:inventory.artifacts.telescope"), value: "", detail: i18n.t("app:inventoryActions.found"), emoji: AppIcons.getIcon("other.telescope"), tone: EFFECT_TONES.GAIN
			}
		]
		: [];
}

const ASTRONOMER_EVENT = "SmallEventSpacePacket";

/** Long enough to read what the astronomer is doing before they tell what they see. */
const ASTRONOMER_SEARCH_MS = 2_500;

/** The astronomer takes the time to look at the sky: the search is shown meanwhile, then completed in place. */
function AstronomerOutcome({
	outcome, onContinue
}: OutcomeProps): ReactNode {
	const { data } = outcome;
	const [searching, setSearching] = useState(true);
	const tale = useMemo(() => ({
		meeting: astronomerMeeting(data), search: astronomerSearch(data), findings: astronomerFindings(data)
	}), [data]);
	useEffect(() => {
		const found = setTimeout(() => setSearching(false), ASTRONOMER_SEARCH_MS);
		return (): void => clearTimeout(found);
	}, []);
	return <EventOutcomeScreen
		emoji={smallEventIcon(smallEventKey(outcome.eventName))}
		story={joinParagraphs([tale.meeting, searching ? tale.search : tale.findings])}
		effects={searching ? [] : [...telescopeEffect(data), ...skyRewardEffects(skyRewardOf(data))]}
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
	return outcome.eventName === ASTRONOMER_EVENT
		? <AstronomerOutcome outcome={outcome} onContinue={onContinue} />
		: <ToldSmallEventOutcome outcome={outcome} onContinue={onContinue} />;
}
