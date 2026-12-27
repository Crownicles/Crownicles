import {
	ComponentType, ReactNode, useMemo, useState
} from "react";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	SmallEventWitchResultRes, WITCH_OUTCOMES
} from "ws-packets/src/fromServer/smallEvents/SmallEventWitchResultRes";
import {
	BIG_EVENT_DATA_KINDS, GENERIC_REACTION_KINDS, REPORT_COLLECTOR_DATA_KINDS,
	REPORT_COLLECTOR_REACTION_KINDS, CITY_DATA_KINDS, SHOP_DATA_KINDS, SMALL_EVENT_DATA_KINDS,
	ReactionCollectorData, ReactionCollectorReaction
} from "ws-packets/src/fromServer/collectors";
import { AppIcons } from "@/src/AppIcons";
import {
	AMOUNT_UNITS, formatAmount, formatMoney
} from "@/src/display/Amounts";
import { extraDamageStory } from "@/src/display/Affections";
import { formatDurationMinutes } from "@/src/display/ItemEffects";
import { choiceWarnings } from "@/src/collectors/ChoiceWarnings";
import {
	CollectorChoices, useSecondsLeft
} from "@/src/collectors/CollectorPrompt";
import { CityCollector } from "@/src/collectors/CityCollector";
import {
	BuyCategorySlotCollector, ShopCollector, SkipMissionCollector
} from "@/src/collectors/ShopCollector";
import { SmallEventShopCollector } from "@/src/collectors/SmallEventShopCollector";
import { RecipeShopCollector } from "@/src/collectors/RecipeShopCollector";
import { PveIslandInvitationCollector } from "@/src/collectors/PveIslandInvitationCollector";
import { PveFightCollector } from "@/src/collectors/PveFightCollector";
import {
	collectorDescription, collectorTitle, eventPromptIcon, isEventPrompt
} from "@/src/collectors/CollectorLabels";
import type {
	LotteryOutcome as LotteryOutcomeData,
	TokenOutcomeRequiringAcknowledgement
} from "@/src/collectors/ReportEventStore";
import {
	Button, ButtonRow, Footer, Screen, StoryNote
} from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { ReplyCountdown } from "@/src/collectors/ReplyCountdown";
import { i18n } from "@/src/translations/i18n";
import { joinParagraphs } from "@/src/display/Paragraphs";
import {
	ActionBanner, Card, Effect, ExpandableEntry, ExpandableList, Fact, QuestionSheet, Standing
} from "@/src/design/Sections";
import { Check } from "@/src/design/FightIcons";
import {
	EventJournal, EventOutcomeScreen, usePlayerPseudo
} from "@/src/collectors/EventOutcomeScreen";
import { plainStory } from "@/src/display/Markdown";
import { SailCollector } from "@/src/components/SailReinforcement";
import { TokenMerchantAway } from "@/src/components/TokenMerchantAway";
import {
	DestinationMap, KingdomMapPage, useStandingTown
} from "@/src/components/WorldMap";
import { useLayout } from "@/src/design/Layout";
import { SplitView } from "@/src/design/SplitView";
import {
	amountEffect, gainEffect, lossEffect, lostAmountEffect, moneyEffects, presentEffects
} from "@/src/display/OutcomeEffects";
import { LotteryReward } from "ws-packets/src/fromServer/smallEvents/SmallEventLotteryRes";
import { withKarmaTrend } from "@/src/display/SmallEventTexts";
import { anyTranslation } from "@/src/translations/RandomTranslation";
import { useContest } from "@/src/onboarding/Contest";
import { GuideTip } from "@/src/onboarding/GuideTip";
import { ONBOARDING_MISSION_IDS } from "ws-packets/src/objects/Onboarding";

/** Being occupied is the alteration that only costs time: Discord never draws its emoji after a story. */
const OCCUPIED_EFFECT = "occupied";

function isBigEvent(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === BIG_EVENT_DATA_KINDS.COLLECTOR;
}

function isDestination(collector: ReactionCollectorCreation): boolean {
	return collector.data.type === REPORT_COLLECTOR_DATA_KINDS.DESTINATION;
}

function reactionIndex(collector: ReactionCollectorCreation, type: string): number {
	return collector.reactions.findIndex(reaction => reaction.type === type);
}

function formatTokens(value: number): string {
	return formatAmount(value, AMOUNT_UNITS.TOKEN);
}

function eventEyebrow(collector: ReactionCollectorCreation): string {
	if (isBigEvent(collector)) {
		return i18n.t("app:adventure.event.eyebrow");
	}
	if (isDestination(collector)) {
		return i18n.t("app:adventure.destination.eyebrow");
	}
	return i18n.t("app:adventure.smallEvent.eyebrow");
}

function lotteryOutcomeText(outcome: LotteryOutcomeData): string {
	switch (outcome.kind) {
		case "win":
			return i18n.t(`smallEvents:lottery.${outcome.packet.level}.success`, {
				lostTime: outcome.packet.lostTime,
				lostTimeDisplay: formatDurationMinutes(outcome.packet.lostTime)
			}) + i18n.t(`smallEvents:lottery.rewardTypeText.${outcome.packet.winReward}`, { reward: outcome.packet.winAmount - (outcome.packet.moneyBlessingBonus ?? 0) });
		case "lose":
			return i18n.t(`smallEvents:lottery.${outcome.packet.level}.${outcome.packet.moneyLost > 0 ? "failWithMalus" : "fail"}`, {
				lostTime: outcome.packet.lostTime,
				lostTimeDisplay: formatDurationMinutes(outcome.packet.lostTime),
				money: outcome.packet.moneyLost
			});
		case "poor":
			return withKarmaTrend(i18n.t("smallEvents:lottery.poor"), outcome.packet.karma);
		default:
			return i18n.t("smallEvents:lottery.end");
	}
}

type TokenMerchantData = Extract<ReactionCollectorData, { type: typeof REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT }>;

function merchantReactionIndex(reactions: ReactionCollectorReaction[], amount: number): number {
	return reactions.findIndex(reaction => reaction.type === REPORT_COLLECTOR_REACTION_KINDS.TOKEN_MERCHANT_BUY
		&& reaction.data.amount === amount);
}

/** Each bundle is bought from its own row, where its price and the money left are already written. */
function MerchantPurchase({
	amount, data, index, expanded, onToggle, onChoose, submitting
}: {
	amount: number;
	data: TokenMerchantData["data"];
	index: number;
	expanded: boolean;
	onToggle: () => void;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
}): ReactNode {
	const price = amount * data.pricePerToken;
	const affordable = index >= 0 && price <= data.playerMoney;
	return <ExpandableEntry
		label={plainStory(i18n.t("commands:report.tokenMerchant.buyButton", {
			count: amount, price
		}))}
		{...affordable ? {} : { caption: i18n.t("app:city.locks.missingMoney", { amount: formatMoney(price - data.playerMoney) }) }}
		dimmed={submitting || !affordable}
		expanded={expanded}
		onToggle={onToggle}
	>
		<ExpandableList>
			<Fact label={i18n.t("app:adventure.tokens.fields.received")} value={`+${formatTokens(amount)}`} />
			<Fact label={i18n.t("app:adventure.tokens.fields.costMoney")} value={`-${formatMoney(price)}`} />
			<Fact label={i18n.t("app:adventure.tokens.fields.remainingMoney")} value={formatMoney(data.playerMoney - price)} />
		</ExpandableList>
		<ActionBanner
			icon={Check}
			label={i18n.t("app:adventure.tokens.merchant.confirm")}
			pending={submitting}
			{...affordable ? {} : { lock: { reason: i18n.t("app:city.locks.missingMoney", { amount: formatMoney(price - data.playerMoney) }) } }}
			onPress={(): void => onChoose(index)}
		/>
	</ExpandableEntry>;
}

function TokenUseCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
}): ReactNode {
	if (collector.data.type !== REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS) {
		return null;
	}
	const acceptIndex = reactionIndex(collector, GENERIC_REACTION_KINDS.ACCEPT);
	const refuseIndex = reactionIndex(collector, GENERIC_REACTION_KINDS.REFUSE);
	const canConfirm = acceptIndex >= 0
		&& collector.data.data.playerTokens >= collector.data.data.cost
		&& !submitting;
	const canRefuse = refuseIndex >= 0 && !submitting;

	return (
		<QuestionSheet
			caption={i18n.t("app:adventure.tokens.merchant.eyebrow")}
			title={i18n.t("app:adventure.tokens.use.title")}
			subtitle={i18n.t("app:adventure.tokens.use.description", { count: collector.data.data.cost })}
			emblem={<TwemojiIcon emoji={AppIcons.getIcon("unitValues.token")} size={Theme.dimensions.headerIcon} />}
			onClose={canRefuse ? (): void => onChoose(refuseIndex) : (): void => undefined}
		>
			<ActionBanner
				icon={Check}
				label={i18n.t("app:adventure.tokens.use.confirm", { count: collector.data.data.cost })}
				pending={submitting}
				{...canConfirm ? {} : { lock: { reason: i18n.t("app:adventure.tokens.use.description", { count: collector.data.data.cost }) } }}
				onPress={(): void => onChoose(acceptIndex)}
			/>
			<ButtonRow>
				<Button disabled={!canRefuse} onPress={canRefuse ? (): void => onChoose(refuseIndex) : undefined}>
					{i18n.t("app:adventure.tokens.use.cancel")}
				</Button>
			</ButtonRow>
		</QuestionSheet>
	);
}

/** A server older than the app does not tell its limits: the merchant then keeps to his offer. */
function merchantStory(data: TokenMerchantData["data"]): string {
	return data.maxDaily === undefined || data.maxWeekly === undefined
		? i18n.t("app:adventure.tokens.merchant.description")
		: i18n.t("commands:report.tokenMerchant.description", data);
}

function TokenMerchantCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
}): ReactNode {
	const [openAmount, setOpenAmount] = useState<number>();
	const pseudo = usePlayerPseudo();
	const secondsLeft = useSecondsLeft(collector.endTime);
	if (collector.data.type !== REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT) {
		return null;
	}
	const { amounts } = collector.data.data;
	const data = collector.data.data;
	const refuseIndex = reactionIndex(collector, GENERIC_REACTION_KINDS.REFUSE);

	return (
		<Screen reading>
			<EventJournal
				reading
				emoji={AppIcons.getIconOrNull("unitValues.token") ?? undefined}
				title={plainStory(i18n.t("commands:report.tokenMerchant.title", { pseudo }))}
				story={merchantStory(data)}
			/>
			<Card>{amounts.map(amount => <MerchantPurchase
				key={amount}
				amount={amount}
				data={data}
				index={merchantReactionIndex(collector.reactions, amount)}
				expanded={openAmount === amount}
				onToggle={(): void => setOpenAmount(openAmount === amount ? undefined : amount)}
				onChoose={onChoose}
				submitting={submitting}
			/>)}</Card>
			{refuseIndex >= 0
				? <ButtonRow>
					<Button disabled={submitting} onPress={submitting ? undefined : (): void => onChoose(refuseIndex)}>
						{plainStory(i18n.t("commands:report.tokenMerchant.refuseButton"))}
					</Button>
				</ButtonRow>
				: null}
			<ReplyCountdown secondsLeft={secondsLeft} pending={submitting} />
		</Screen>
	);
}
type AdventureCollectorProps = {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
};

const SPECIALIZED_COLLECTORS: Partial<Record<ReactionCollectorData["type"], ComponentType<AdventureCollectorProps>>> = {
	[REPORT_COLLECTOR_DATA_KINDS.USE_TOKENS]: TokenUseCollector,
	[REPORT_COLLECTOR_DATA_KINDS.TOKEN_MERCHANT]: TokenMerchantCollector,
	[REPORT_COLLECTOR_DATA_KINDS.REINFORCE_SAIL]: SailCollector,
	[REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT]: PveFightCollector,
	[CITY_DATA_KINDS.CITY]: CityCollector,
	[SHOP_DATA_KINDS.COLLECTOR]: ShopCollector,
	[SHOP_DATA_KINDS.SKIP_MISSION]: SkipMissionCollector,
	[SHOP_DATA_KINDS.BUY_SLOT]: BuyCategorySlotCollector,
	[SMALL_EVENT_DATA_KINDS.SHOP]: SmallEventShopCollector,
	[SMALL_EVENT_DATA_KINDS.EPIC_SHOP]: SmallEventShopCollector,
	[SMALL_EVENT_DATA_KINDS.RECIPE_SHOP]: RecipeShopCollector,
	[SMALL_EVENT_DATA_KINDS.PVE_ISLAND]: PveIslandInvitationCollector
};

/** Reaching the first city is the contest's next trial: the guide holds the newcomer back before a new road. */
function DestinationGuide({ collector }: { collector: ReactionCollectorCreation }): ReactNode {
	const contest = useContest();
	const canStay = reactionIndex(collector, REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY) >= 0;
	const shopTrial = contest?.missionId === ONBOARDING_MISSION_IDS.VISIT_CITY_NPC;
	if (!canStay || !shopTrial) {
		return null;
	}
	return <GuideTip text={i18n.t("app:contest.tips.stayInCity")} testID="guide-tip-stay-in-city" />;
}

/** The picture of a place shows what the pet can explore there, except where it is not allowed to leave. */
function destinationSubtitle(collector: ReactionCollectorCreation): string | undefined {
	const forbidden = collector.reactions.some(reaction => reaction.type === REPORT_COLLECTOR_REACTION_KINDS.DESTINATION && reaction.data.allowsExpeditions === false);
	return forbidden ? i18n.t("app:collector.descriptions.destination") : collectorDescription(collector);
}

/** Where to go next, with the map above the roads or, on a wide screen, beside them. */
function DestinationChoice(props: AdventureCollectorProps): ReactNode {
	const { panes } = useLayout();
	const town = useStandingTown();
	return <SplitView
		main={<Screen>
			<Standing
				caption={eventEyebrow(props.collector)}
				title={collectorTitle(props.collector.data)}
				subtitle={destinationSubtitle(props.collector)}
			>
				{panes ? null : <DestinationMap />}
			</Standing>
			<DestinationGuide collector={props.collector} />
			<Footer><CollectorChoices
				{...props}
				lead={{
					type: REPORT_COLLECTOR_REACTION_KINDS.STAY_IN_CITY, caption: town
				}}
			/></Footer>
		</Screen>}
		detail={null}
		placeholder={<KingdomMapPage />}
	/>;
}

/** The report-owned collector is rendered in the same screen hierarchy as the mobile mockup. */
export function AdventureCollector(props: AdventureCollectorProps): ReactNode {
	const SpecializedCollector = SPECIALIZED_COLLECTORS[props.collector.data.type];
	if (SpecializedCollector) {
		return <SpecializedCollector {...props} />;
	}
	const description = collectorDescription(props.collector);
	if (isEventPrompt(props.collector.data)) {
		return (
			<Screen reading>
				<EventJournal reading emoji={eventPromptIcon(props.collector.data)} story={description ?? ""} />
				{choiceWarnings(props.collector.data).map(warning => <StoryNote key={warning}>{warning}</StoryNote>)}
				<Footer><CollectorChoices {...props} /></Footer>
			</Screen>
		);
	}
	if (isDestination(props.collector)) {
		return <DestinationChoice {...props} />;
	}
	return (
		<Screen>
			<Standing caption={eventEyebrow(props.collector)} title={collectorTitle(props.collector.data)} subtitle={description} />
			<Footer><CollectorChoices {...props} /></Footer>
		</Screen>
	);
}

/** Every unit a big event may hand out or take away, with the emoji the game uses for it. */
const OUTCOME_UNITS = {
	score: "score",
	money: "money",
	lostMoney: "lostMoney",
	health: "health",
	lostHealth: "lostHealth",
	energy: "energy",
	gem: "gem",
	token: "token",
	xp: "xp",
	time: "time"
} as const;

/** The Discord keys of each merchant answer: `${key}Title` names the page, `${key}Description` tells it. */
const TOKEN_OUTCOME_KEYS: Record<TokenOutcomeRequiringAcknowledgement["kind"], string> = {
	bought: "bought",
	tooMuch: "tooMuch",
	full: "full",
	cannotAfford: "cannotAfford",
	charity: "charity",
	charityAlreadyUsed: "charityAlreadyUsed"
};

function tokensReceived(outcome: TokenOutcomeRequiringAcknowledgement): number | undefined {
	return outcome.kind === "bought" || outcome.kind === "charity" ? outcome.packet.amount : undefined;
}

/** The token merchant's answer, told with the words Discord uses and the tokens it handed over. */
export function TokenOutcome({
	outcome, onContinue
}: {
	outcome: TokenOutcomeRequiringAcknowledgement;
	onContinue: () => void;
}): ReactNode {
	const pseudo = usePlayerPseudo();
	if (outcome.kind === "tooMuch") {
		return <TokenMerchantAway nextPurchaseAt={outcome.packet.nextPurchaseAt} onContinue={onContinue} />;
	}
	const key = `commands:report.tokenMerchant.${TOKEN_OUTCOME_KEYS[outcome.kind]}`;
	const received = tokensReceived(outcome);
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull("unitValues.token") ?? undefined}
		title={plainStory(i18n.t(`${key}Title`, { pseudo }))}
		story={i18n.t(`${key}Description`, received === undefined ? {} : { count: received })}
		effects={presentEffects([received === undefined ? null : amountEffect(i18n.t("app:adventure.event.fields.tokens"), received, { gain: OUTCOME_UNITS.token })])}
		continueLabel={i18n.t("app:adventure.tokens.continue")}
		onContinue={onContinue}
	/>;
}

const LOTTERY_REWARD_UNITS: Record<LotteryReward, string> = {
	money: OUTCOME_UNITS.money,
	xp: OUTCOME_UNITS.xp,
	points: OUTCOME_UNITS.score,
	guildXp: OUTCOME_UNITS.xp
};

function lostTimeEffect(lostTime: number): Effect | null {
	return lostTime > 0 ? lossEffect(i18n.t("app:adventure.event.fields.timeLost"), formatDurationMinutes(lostTime), { unit: OUTCOME_UNITS.time }) : null;
}

function lotteryEffects(outcome: LotteryOutcomeData): Effect[] {
	switch (outcome.kind) {
		case "win":
			return presentEffects([
				...outcome.packet.winReward === "money"
					? moneyEffects(i18n.t("app:adventure.lottery.rewards.money"), outcome.packet.winAmount, outcome.packet.moneyBlessingBonus)
					: [amountEffect(i18n.t(`app:adventure.lottery.rewards.${outcome.packet.winReward}`), outcome.packet.winAmount, { gain: LOTTERY_REWARD_UNITS[outcome.packet.winReward] })],
				lostTimeEffect(outcome.packet.lostTime)
			]);
		case "lose":
			return presentEffects([
				lostAmountEffect(i18n.t("app:adventure.lottery.fields.moneyLost"), outcome.packet.moneyLost, OUTCOME_UNITS.lostMoney),
				lostTimeEffect(outcome.packet.lostTime)
			]);
		default:
			return [];
	}
}

/** Shows the exact resolution sent after a lottery collector is answered. */
export function LotteryOutcome({
	outcome, onContinue
}: {
	outcome: LotteryOutcomeData;
	onContinue: () => void;
}): ReactNode {
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull("smallEvents.lottery") ?? undefined}
		story={lotteryOutcomeText(outcome)}
		effects={lotteryEffects(outcome)}
		continueLabel={i18n.t("app:adventure.smallEvent.continue")}
		onContinue={onContinue}
	/>;
}

function witchEffectApplied(outcome: SmallEventWitchResultRes): boolean {
	return outcome.forceEffect || outcome.outcome === WITCH_OUTCOMES.EFFECT;
}

/** Only the occupied effect costs time, and Discord says how much after the outcome. */
function witchCostTime(outcome: SmallEventWitchResultRes): boolean {
	return witchEffectApplied(outcome) && outcome.effectId === OCCUPIED_EFFECT && outcome.timeLostMinutes > 0;
}

function witchTimeOutro(outcome: SmallEventWitchResultRes): string {
	if (!witchCostTime(outcome)) {
		return "";
	}
	return ` ${anyTranslation("smallEvents:witch.witchEventResults.outcomes.2.time", {
		lostTime: outcome.timeLostMinutes, lostTimeDisplay: formatDurationMinutes(outcome.timeLostMinutes)
	})}`;
}

function witchForcedEffectUnnamed(outcome: SmallEventWitchResultRes): boolean {
	return outcome.forceEffect && outcome.outcome !== WITCH_OUTCOMES.EFFECT && outcome.effectId !== OCCUPIED_EFFECT;
}

/** A forced effect the outcome text does not already name gets its emoji appended, as on Discord. */
function witchForcedEmoji(outcome: SmallEventWitchResultRes): string {
	if (!witchForcedEffectUnnamed(outcome)) {
		return "";
	}
	return ` ${AppIcons.getIconOrNull(`effects.${outcome.effectId}`) ?? ""}`;
}

function witchRecipe(outcome: SmallEventWitchResultRes): string | null {
	return outcome.discoveredRecipe
		? i18n.t("commands:report.city.homes.cooking.recipeDiscovered", { recipe: i18n.t("models:cooking.recipeDisplay", outcome.discoveredRecipe) })
		: null;
}

/** The Discord account of the witch's brew: the ingredient or advice, what it did, and what it cost. */
function witchOutcomeDescription(outcome: SmallEventWitchResultRes): string {
	const outcomeKey = outcome.outcome === WITCH_OUTCOMES.EFFECT ? `2.${outcome.effectId}` : String(outcome.outcome + 1);
	const witchEvent = `${i18n.t(`smallEvents:witch.witchEventNames.${outcome.ingredientId}`)} ${AppIcons.getIconOrNull(`witchSmallEvent.${outcome.ingredientId}`) ?? ""}`.toLowerCase();
	return joinParagraphs([
		`${anyTranslation(`smallEvents:witch.witchEventResults.${outcome.isIngredient ? "ingredientIntros" : "adviceIntros"}`, { witchEvent })} ${
			anyTranslation(`smallEvents:witch.witchEventResults.outcomes.${outcomeKey}`, { lifeLoss: outcome.lifeLoss })}${witchTimeOutro(outcome)}${witchForcedEmoji(outcome)}`,
		extraDamageStory(outcome.extraDamage),
		witchRecipe(outcome)
	]);
}

function witchEffect(outcome: SmallEventWitchResultRes): Effect | null {
	if (!outcome.forceEffect && outcome.outcome !== WITCH_OUTCOMES.EFFECT) {
		return null;
	}
	const emoji = AppIcons.getIconOrNull(`effects.${outcome.effectId}`);
	return lossEffect(i18n.t("app:adventure.witch.fields.effect"), i18n.t(`error:effects.${outcome.effectId}.self`), emoji ? { emoji } : {});
}

function witchEffects(outcome: SmallEventWitchResultRes): Effect[] {
	return presentEffects([
		witchEffect(outcome),
		outcome.outcome === WITCH_OUTCOMES.LIFE_LOSS ? lostAmountEffect(i18n.t("app:adventure.event.fields.health"), outcome.lifeLoss, OUTCOME_UNITS.lostHealth) : null,
		lostTimeEffect(outcome.timeLostMinutes),
		outcome.discoveredRecipe
			? gainEffect(i18n.t("app:adventure.witch.fields.recipe"), i18n.t("models:cooking.recipeDisplay", outcome.discoveredRecipe))
			: null
	]);
}

export function WitchOutcome({
	outcome, onContinue
}: {
	outcome: SmallEventWitchResultRes;
	onContinue: () => void;
}): ReactNode {
	const story = useMemo(() => witchOutcomeDescription(outcome), [outcome]);
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull("smallEvents.witch") ?? undefined}
		story={story}
		effects={witchEffects(outcome)}
		continueLabel={i18n.t("app:adventure.smallEvent.continue")}
		onContinue={onContinue}
	/>;
}
