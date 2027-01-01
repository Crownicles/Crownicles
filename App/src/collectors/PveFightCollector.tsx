import {
	ReactNode, useState
} from "react";
import {
	LayoutChangeEvent, View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	GENERIC_REACTION_KINDS, REPORT_COLLECTOR_DATA_KINDS
} from "ws-packets/src/fromServer/collectors";
import { MonsterStats } from "ws-packets/src/objects/Fight";
import {
	deadlineHint, useSecondsLeft
} from "@/src/collectors/CollectorPrompt";
import {
	collectorDescription, eventPromptIcon, reactionLabel
} from "@/src/collectors/CollectorLabels";
import {
	EventJournal, EventOutcomeScreen
} from "@/src/collectors/EventOutcomeScreen";
import { eventSilence } from "@/src/collectors/EventSilence";
import { TimeUp } from "@/src/collectors/TimeUpNotice";
import {
	PVE_FIGHT_OUTCOMES, PveFightOutcome
} from "@/src/collectors/ReportEventStore";
import {
	Button, Note, Screen, SectionHeader
} from "@/src/design/Primitives";
import {
	ActionBanner, Figures, Standing
} from "@/src/design/Sections";
import { CONTENT_WIDTH } from "@/src/design/Layout";
import { PageFade } from "@/src/design/PageFade";
import {
	TabBarSpaceProvider, useTabBarSpace
} from "@/src/design/TabBarSpace";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { splitLeadingEmoji } from "@/src/design/TwemojiText";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";

const MONSTER_STATS = [
	"energy",
	"attack",
	"defense",
	"speed"
] as const;

/** Over how much of the page the story thins out above the choice. */
const FADE_RISE = 40;

/** The choice only stays in sight while it leaves at least this share of the page to the story. */
const LARGEST_CHOICE_SHARE = 0.5;

const useStyles = createStyles(() => ({
	page: { flex: 1 },
	footer: {
		position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: Theme.spacing.xl
	},

	/** As wide as the page above it, which does not fill a wide screen. */
	fixedChoice: {
		width: "100%", maxWidth: CONTENT_WIDTH - Theme.spacing.xl * 2, alignSelf: "center"
	},
	inlineChoice: { marginBottom: Theme.spacing.xl },
	choice: { gap: Theme.spacing.sm }
}));

/** The boss the player is about to face, with the numbers Discord prints under its story. */
function MonsterCard({ monster }: { monster: MonsterStats }): ReactNode {
	const icon = AppIcons.getIconOrNull(`monsters.${monster.id}`);
	return <Standing
		{...icon ? { emblem: <TwemojiIcon emoji={icon} size={Theme.dimensions.headerIcon} /> } : {}}
		caption={i18n.t("app:battle.level", { level: monster.level })}
		title={i18n.t(`models:monsters.${monster.id}.name`)}
	>
		<Figures items={MONSTER_STATS.map(stat => ({
			caption: i18n.t(`app:adventure.pveFight.stats.${stat}`), value: formatNumber(monster[stat]), unit: stat
		}))} />
	</Standing>;
}

type PveFightProps = {
	collector: ReactionCollectorCreation;
	onChoose: (reactionIndex: number) => void;
	submitting: boolean;
};

/** To fight or to wait, with the little time left to say so. */
function BossChoice({
	collector, onChoose, submitting
}: PveFightProps): ReactNode {
	const styles = useStyles();
	const secondsLeft = useSecondsLeft(collector.endTime);
	const locked = submitting || secondsLeft === 0;
	const choiceOf = (type: string): {
		emoji?: string; label: string; onPress: () => void;
	} => {
		const index = collector.reactions.findIndex(reaction => reaction.type === type);
		const {
			emoji, text
		} = splitLeadingEmoji(reactionLabel(collector.reactions[index], collector.data));
		return {
			...emoji ? { emoji } : {}, label: text, onPress: (): void => onChoose(index)
		};
	};
	const fight = choiceOf(GENERIC_REACTION_KINDS.ACCEPT);
	const {
		label: waitLabel, ...wait
	} = choiceOf(GENERIC_REACTION_KINDS.REFUSE);
	return <View style={styles.choice}>
		<SectionHeader first action={deadlineHint(secondsLeft, submitting)} hintStandsOut>{i18n.t("app:collector.yourAction")}</SectionHeader>
		<ActionBanner {...fight} pending={submitting} disabled={locked} />
		<Button {...wait} disabled={locked}>{waitLabel}</Button>
	</View>;
}

/** The boss first, then the story, which scrolls under the choice: thirty seconds are too few to look for the buttons. */
function BossEncounter({
	monster, ...props
}: PveFightProps & { monster: MonsterStats }): ReactNode {
	const styles = useStyles();
	const tabBarSpace = useTabBarSpace();
	const insets = useSafeAreaInsets();
	const [pageHeight, setPageHeight] = useState<number>();
	const [choiceHeight, setChoiceHeight] = useState(0);
	const [answered, setAnswered] = useState(false);

	// Measured even when it is not fixed, so that a turned tablet or another text size finds its place again.
	const fixed = pageHeight === undefined || choiceHeight <= pageHeight * LARGEST_CHOICE_SHARE;
	const foot = Math.max(tabBarSpace, insets.bottom) + Theme.spacing.sm;
	const measure = (event: LayoutChangeEvent): void => setChoiceHeight(event.nativeEvent.layout.height);
	const choice = <BossChoice {...props} submitting={props.submitting || answered} onChoose={(index): void => {
		setAnswered(true);
		props.onChoose(index);
	}} />;
	return <View style={styles.page} onLayout={(event): void => setPageHeight(event.nativeEvent.layout.height)} testID="boss-page">
		<TabBarSpaceProvider space={fixed ? choiceHeight + foot : tabBarSpace}>
			<Screen reading>
				<MonsterCard monster={monster} />

				{/* Before the story: at its end, the time would run out on the way down. */}
				{fixed ? null : <View style={styles.inlineChoice} onLayout={measure} testID="boss-choice">{choice}</View>}
				<EventJournal reading emoji={eventPromptIcon(props.collector.data)} story={collectorDescription(props.collector) ?? ""} />
				<Note>{i18n.t(`models:monsters.${monster.id}.description`)}</Note>
			</Screen>
		</TabBarSpaceProvider>
		{fixed
			? <View pointerEvents="box-none" style={[styles.footer, { paddingBottom: foot }]} testID="boss-choice-fixed">
				{/* Plain from the title of the choice down: nothing is read behind it. */}
				<PageFade rise={FADE_RISE} solidFrom={FADE_RISE / (FADE_RISE + choiceHeight + foot)} ground="paper" />
				<View style={styles.fixedChoice} onLayout={measure} testID="boss-choice">{choice}</View>
			</View>
			: null}
	</View>;
}

export function PveFightCollector(props: PveFightProps): ReactNode {
	const { data } = props.collector;
	return data.type === REPORT_COLLECTOR_DATA_KINDS.PVE_FIGHT
		? <BossEncounter key={props.collector.id} monster={data.data.monster} {...props} />
		: null;
}

const PVE_FIGHT_OUTCOME_TEXTS: Record<PveFightOutcome, {
	icon: string; story: string;
}> = {
	[PVE_FIGHT_OUTCOMES.REFUSED]: {
		icon: "pveFights.waitABit", story: "commands:report.pveFightRefusedStory"
	},
	[PVE_FIGHT_OUTCOMES.NO_MONSTER]: {
		icon: "collectors.warning", story: "commands:fight.monsterNotFound"
	}
};

/** An encounter that ended without a fight: the player hid, or the island had no boss to offer. */
export function PveFightOutcomeScreen({
	outcome, onContinue
}: {
	outcome: PveFightOutcome; onContinue: () => void;
}): ReactNode {
	const {
		icon, story
	} = PVE_FIGHT_OUTCOME_TEXTS[outcome];
	const [unanswered] = useState(() => outcome === PVE_FIGHT_OUTCOMES.REFUSED && eventSilence.isKept());
	return <EventOutcomeScreen
		emoji={AppIcons.getIconOrNull(icon) ?? undefined}
		story={i18n.t(unanswered ? "app:collector.timeUp.boss" : story)}
		{...unanswered ? { notice: <TimeUp /> } : {}}
		effects={[]}
		continueLabel={i18n.t("app:adventure.continueReport")}
		onContinue={onContinue}
	/>;
}
