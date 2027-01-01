import {
	ReactNode, useState
} from "react";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, PLAYER_UTILITY_DATA_KINDS, ReactionCollectorDataOf
} from "ws-packets/src/fromServer/collectors";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import {
	Clock3, HeartPulse
} from "@/src/design/FightIcons";
import {
	Button, ButtonRow, SectionHeader, StoryNote
} from "@/src/design/Primitives";
import {
	ActionBanner, Card, ExpandableEntry, Fact, Figures, LockHint, Notice, NOTICE_TONES
} from "@/src/design/Sections";
import { Story } from "@/src/design/Story";
import { affectionName } from "@/src/display/Affections";
import { formatNumber } from "@/src/display/Amounts";
import { formatTimeUntil } from "@/src/display/ItemEffects";
import { gameRules } from "@/src/rules/GameRules";
import {
	CLOCK_INTERVALS, useCurrentTime
} from "@/src/store/useCurrentTime";
import { i18n } from "@/src/translations/i18n";

type RespawnQuote = ReactionCollectorDataOf<typeof PLAYER_UTILITY_DATA_KINDS.RESPAWN>["data"];

/** What each line of the bill takes, in the order it is settled; a line worth nothing is left out. */
const CHARGES = [
	{
		label: "lostScore", amount: "lostScore", unit: "score"
	},
	{
		label: "repairBill", amount: "repairBill", unit: "money"
	},
	{
		label: "paidMoney", amount: "paidMoney", unit: "lostMoney"
	},
	{
		label: "debtAdded", amount: "debtAdded", unit: "money"
	},
	{
		label: "debtErased", amount: "debtErased", unit: "money"
	},
	{
		label: "debt", amount: "debt", unit: "money"
	}
] as const satisfies readonly {
	label: string; amount: keyof RespawnQuote; unit: string;
}[];

function BillExplanation(): ReactNode {
	const [expanded, setExpanded] = useState(false);
	return <ExpandableEntry
		label={i18n.t("commands:respawn.confirm.why")}
		expanded={expanded}
		onToggle={(): void => setExpanded(!expanded)}
	>
		<Story>{i18n.t("commands:respawn.confirm.explanation", { count: gameRules().respawn.repairBillMemoryBigEvents })}</Story>
	</ExpandableEntry>;
}

/** How long before the rest while down gives the whole health back, or that it already has: rounded up, health is whole a little before the rest is over. */
export function FullRecovery({
	fullRecoveryAt, whole
}: {
	fullRecoveryAt: number; whole: boolean;
}): ReactNode {
	const currentTime = useCurrentTime(CLOCK_INTERVALS.MINUTE_MS);
	return <LockHint lock={{
		reason: fullRecoveryAt > currentTime && !whole
			? i18n.t("app:death.terms.fullRecoveryIn", { time: formatTimeUntil(fullRecoveryAt, currentTime) })
			: i18n.t("app:death.terms.recovered"),
		icon: Clock3
	}} />;
}

/** A debt that is only what the bill just added would be read as a second one. */
function isWorthALine(quote: RespawnQuote, { amount }: typeof CHARGES[number]): boolean {
	return quote[amount] > 0 && !(amount === "debt" && quote.debt === quote.debtAdded);
}

/** What coming back now costs and gives, weighed against resting some more. */
export function RespawnTerms({ quote }: { quote: RespawnQuote }): ReactNode {
	return <>
		{quote.debt > 0 ? <Notice tone={NOTICE_TONES.DANGER} title={i18n.t("app:death.terms.frozenTitle")} testID="respawn-frozen-money">{i18n.t("commands:respawn.confirm.frozen")}</Notice> : null}
		<Figures items={[
			{
				caption: i18n.t("app:death.terms.health"),
				value: `${formatNumber(quote.health)} / ${formatNumber(quote.maxHealth)}`,
				unit: "health"
			}
		]} />
		<FullRecovery fullRecoveryAt={quote.fullRecoveryAt} whole={quote.health >= quote.maxHealth} />
		<SectionHeader>{i18n.t("commands:respawn.confirm.costTitle")}</SectionHeader>
		<Card>
			{CHARGES.filter(charge => isWorthALine(quote, charge)).map(charge => <Fact
				key={charge.label}
				label={i18n.t(`app:death.terms.${charge.label}`)}
				value={formatNumber(quote[charge.amount])}
				unit={charge.unit}
			/>)}
			{quote.repairBill > 0 ? <BillExplanation /> : null}
		</Card>
		<StoryNote>{i18n.t("app:death.journey")}</StoryNote>
		{quote.alterationId ? <StoryNote>{i18n.t("app:death.terms.alteration", { alteration: affectionName(quote.alterationId) })}</StoryNote> : null}
	</>;
}

/** The answer to the terms, kept in sight under them however long the bill is. */
export function RespawnDecision({
	collector, onChoose, onAccept, submitting
}: {
	collector: ReactionCollectorCreation;
	onChoose: (index: number) => void;

	/** Plays the return before `answer` sends it. */
	onAccept: (answer: () => void) => void;
	submitting: boolean;
}): ReactNode {
	const {
		answer, locked
	} = useCollectorAnswer(collector, onChoose, submitting);
	const reactionIndex = (kind: string): number => collector.reactions.findIndex(reaction => reaction.type === kind);
	return <>
		<ActionBanner
			icon={HeartPulse}
			label={i18n.t("app:death.terms.accept")}
			pending={locked}
			onPress={(): void => onAccept(() => answer(reactionIndex(GENERIC_REACTION_KINDS.ACCEPT)))}
			testID="respawn-accept"
		/>
		<ButtonRow>
			<Button disabled={locked} onPress={(): void => answer(reactionIndex(GENERIC_REACTION_KINDS.REFUSE))}>{i18n.t("commands:respawn.confirm.refuse")}</Button>
		</ButtonRow>
	</>;
}
