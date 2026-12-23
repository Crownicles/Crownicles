import {
	ReactNode, useEffect, useRef, useState
} from "react";
import {
	Animated, Easing, ScrollView, ScrollViewInstance, Text, View
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import { FightEventIcon } from "@/src/components/FightDetails";
import {
	FightEffectChips, FightNarrative
} from "@/src/components/FightNarrative";
import {
	currentExchange, FightHeadline, fighterDisplayName, fightEntryTitle, fightHeadline, fightImpactLabel, fightLineOutcome, fightStory
} from "@/src/display/Fight";
import {
	FIGHT_OUTCOMES, fightCue
} from "@/src/display/FightMotion";
import { joinFacts } from "@/src/display/Facts";
import { i18n } from "@/src/translations/i18n";

/** Room under which the scene lies on one line, the number beside the action: a small phone, or a long list of attacks. */
const ROOMY_SCENE_HEIGHT = 180;
const EMBLEM = {
	roomy: 48, tight: 26, line: 18
} as const;
const ENTRANCE = {
	durationMs: 320, rise: 10
} as const;
const HIT_POP = {
	from: 0.5, friction: 5, tension: 160
} as const;
const THINKING = {
	dots: 3, stepMs: 400
} as const;

/** A line of the exchange, with the space under it. */
const LINE_HEIGHT = 28;
const STORY_LINES = {
	roomy: 3, tight: 1
} as const;

const useStyles = createStyles(colors => ({
	scene: {
		flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", gap: Theme.spacing.sm, paddingVertical: Theme.spacing.sm, overflow: "hidden"
	},
	event: {
		alignItems: "center", gap: Theme.spacing.xs, maxWidth: "100%"
	},
	line: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, maxWidth: "100%"
	},
	naming: {
		alignItems: "center", flexShrink: 1
	},
	namingTight: { alignItems: "flex-start" },
	actor: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	title: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.sectionHeader, lineHeight: 21, color: colors.ink, textAlign: "center"
	},
	hit: {
		fontFamily: Theme.fonts.extraBold, fontSize: 44, lineHeight: 50, letterSpacing: -1.5, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	hitTight: {
		fontSize: 28, lineHeight: 34, letterSpacing: -0.9
	},

	/** What the blow does keeps its room but waits for it to land, so nothing is known before it is seen. */
	held: { opacity: 0 },
	hitLoss: { color: colors.redInk },
	hitGain: { color: colors.greenInk },
	badge: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, paddingHorizontal: Theme.spacing.sm, paddingVertical: 2, borderRadius: Theme.spacing.sm, overflow: "hidden"
	},
	critical: {
		backgroundColor: colors.goldWash, color: colors.goldInk
	},
	missed: {
		backgroundColor: colors.wash, color: colors.muted
	},
	story: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.muted, textAlign: "center"
	},
	recap: {
		alignSelf: "stretch", flexGrow: 0, flexShrink: 1
	},
	recapContent: { paddingHorizontal: Theme.spacing.xs },
	earlier: {
		alignSelf: "stretch", paddingHorizontal: Theme.spacing.xs, opacity: 0.65
	},
	exchangeLine: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, minHeight: LINE_HEIGHT
	},

	/** Whose doing it was, in the colour of their breath and energy: blue for the player, red for the opponent. */
	side: {
		width: 3, height: 16, borderRadius: 2
	},
	sideSelf: { backgroundColor: colors.blue },
	sideOpponent: { backgroundColor: colors.red },
	lineTitle: {
		flexGrow: 1, flexShrink: 1, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.body, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	lineWords: {
		flexShrink: 2, fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	lineNumber: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	hint: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.muted, textAlign: "center"
	},
	thinking: {
		flexDirection: "row", gap: 6, paddingVertical: Theme.spacing.xs
	},
	thinkingDot: {
		width: 7, height: 7, borderRadius: 4, backgroundColor: colors.faint
	},
	thinkingDotDim: { opacity: 0.3 }
}));

/** A critical hit or a miss said in one word, where the story would have taken a sentence. */
function OutcomeBadge({ record }: { record: FightLogRecord }): ReactNode {
	const styles = useStyles();
	const cue = fightCue(record.entry);
	if (cue.critical) {
		return <Text style={[styles.badge, styles.critical]}>{i18n.t("app:battle.critical")}</Text>;
	}
	if (!cue.missed) {
		return null;
	}
	return <Text style={[styles.badge, styles.missed]}>{i18n.t(cue.outcome === FIGHT_OUTCOMES.FIZZLED ? "app:battle.noEffect" : "app:battle.missed")}</Text>;
}

/** The number of the blow, held back until it lands: it bursts in as the fighter is hit. Red when the player pays for it. */
function HitNumber({
	headline, landed, tight
}: {
	headline: FightHeadline; landed: boolean; tight: boolean;
}): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [pop] = useState(() => new Animated.Value(landed ? 1 : HIT_POP.from));
	useEffect(() => {
		if (!landed) {
			return;
		}
		if (still) {
			pop.setValue(1);
			return;
		}
		Animated.spring(pop, {
			toValue: 1, friction: HIT_POP.friction, tension: HIT_POP.tension, useNativeDriver: true
		}).start();
	}, [
		landed,
		pop,
		still
	]);
	return <Animated.Text testID="fight-scene-hit" style={[
		styles.hit,
		tight && styles.hitTight,
		headline.tone === "loss" && styles.hitLoss,
		headline.tone === "gain" && styles.hitGain,
		{
			opacity: landed ? 1 : 0, transform: [{ scale: pop }]
		}
	]}>{fightImpactLabel(headline.impact)}</Animated.Text>;
}

/** The action being played, or the last one: who, what, and what it did. */
function SceneEvent({
	record, landed, tight
}: {
	record: FightLogRecord; landed: boolean; tight: boolean;
}): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [shown] = useState(() => new Animated.Value(still || landed ? 1 : 0));
	useEffect(() => {
		Animated.timing(shown, {
			toValue: 1, duration: ENTRANCE.durationMs, easing: Easing.out(Easing.cubic), useNativeDriver: true
		}).start();
	}, [shown]);
	const { entry } = record;
	const story = fightStory(entry);
	const {
		headline, others
	} = fightHeadline(entry);
	const icon = <FightEventIcon entry={entry} size={tight ? EMBLEM.tight : EMBLEM.roomy} />;
	const naming = <View style={[styles.naming, tight && styles.namingTight]}>
		<Text style={styles.actor} numberOfLines={1}>{fighterDisplayName(entry.fighter)}</Text>
		<Text style={styles.title} numberOfLines={tight ? 1 : 2}>{fightEntryTitle(entry)}</Text>
	</View>;
	const held = landed ? undefined : styles.held;
	const outcome = <>
		{headline ? <HitNumber headline={headline} landed={landed} tight={tight} /> : null}
		<View style={held}><OutcomeBadge record={record} /></View>
	</>;
	return <Animated.View
		testID="fight-scene-event"
		style={[
			styles.event,
			{
				opacity: shown,
				transform: [
					{ translateY: shown.interpolate({
						inputRange: [0, 1], outputRange: [ENTRANCE.rise, 0]
					}) }
				]
			}
		]}
	>
		{tight
			? <View style={styles.line}>{icon}{naming}{outcome}</View>
			: <>{icon}{naming}<View style={styles.line}>{outcome}</View></>}
		{story ? <FightNarrative style={styles.story} numberOfLines={tight ? STORY_LINES.tight : STORY_LINES.roomy}>{story}</FightNarrative> : null}
		<View style={held}><FightEffectChips effects={others} centered /></View>
	</Animated.View>;
}

/** One event of the exchange on one line: on whose side, what, and what it did. */
function ExchangeLine({ record }: { record: FightLogRecord }): ReactNode {
	const styles = useStyles();
	const { entry } = record;
	const {
		numbers, words
	} = fightLineOutcome(entry);
	return <View style={styles.exchangeLine} accessible accessibilityLabel={joinFacts([
		fighterDisplayName(entry.fighter),
		fightEntryTitle(entry),
		words,
		...numbers.map(({ impact }) => fightImpactLabel(impact))
	])} testID="fight-scene-line">
		<View style={[styles.side, entry.fighter.isSelf ? styles.sideSelf : styles.sideOpponent]} />
		<FightEventIcon entry={entry} size={EMBLEM.line} />
		<Text style={styles.lineTitle} numberOfLines={1}>{fightEntryTitle(entry)}</Text>
		<OutcomeBadge record={record} />
		{words ? <Text style={styles.lineWords} numberOfLines={1}>{words}</Text> : null}
		{numbers.map(number => <Text key={`${number.impact.source}:${number.impact.kind}`} style={[
			styles.lineNumber,
			number.tone === "loss" && styles.hitLoss,
			number.tone === "gain" && styles.hitGain
		]}>{fightImpactLabel(number.impact)}</Text>)}
	</View>;
}

/** What the player reads before acting: every event since their last move, none left out, the latest at the bottom. */
function ExchangeRecap({ entries }: { entries: FightLogRecord[] }): ReactNode {
	const styles = useStyles();
	const scroll = useRef<ScrollViewInstance>(null);
	return <ScrollView
		ref={scroll}
		style={styles.recap}
		contentContainerStyle={styles.recapContent}
		onContentSizeChange={(): void => scroll.current?.scrollToEnd({ animated: false })}
		testID="fight-scene-recap"
	>{entries.map(record => <ExchangeLine key={record.sequence} record={record} />)}</ScrollView>;
}

/** Three dots while the opponent picks its action, the way a messenger shows someone typing. */
function OpponentThinking(): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [lit, setLit] = useState(0);
	useEffect(() => {
		if (still) {
			return undefined;
		}
		const step = setInterval(() => setLit(dot => (dot + 1) % THINKING.dots), THINKING.stepMs);
		return (): void => clearInterval(step);
	}, [still]);
	return <View style={styles.thinking} accessible accessibilityLabel={i18n.t("app:arena.waiting")} testID="fight-scene-thinking">
		{Array.from({ length: THINKING.dots }, (_, dot) => <View key={dot} style={[styles.thinkingDot, !still && dot !== lit && styles.thinkingDotDim]} />)}
	</View>;
}

function SceneOpening({ ownTurn }: { ownTurn: boolean }): ReactNode {
	const styles = useStyles();
	return <>
		<Text style={styles.title}>{i18n.t(ownTurn ? "app:battle.ready" : "app:battle.opening")}</Text>
		<Text style={styles.hint}>{i18n.t("app:battle.detailsHint")}</Text>
	</>;
}

/** How many earlier events fit over the one being played without squeezing it. */
function earlierLineCount(height: number): number {
	return Math.max(0, Math.floor((height - ROOMY_SCENE_HEIGHT) / LINE_HEIGHT));
}

/**
 * What happens between the two fighters. A turn may chain several events (a blow, a state, a pet): each is
 * played in large, one at a time, over the lines of those before it; once it is the player's turn, all of
 * them stand together on equal lines. The whole fight stays a press away, in the journal.
 */
export function FightScene({
	entries, landed, playing, opponentThinking, ownTurn
}: {
	entries: FightLogRecord[];

	/** Whether the latest action has hit: its number waits for the blow. */
	landed: boolean;

	/** Whether the latest action is still being told. */
	playing: boolean;
	opponentThinking: boolean;
	ownTurn: boolean;
}): ReactNode {
	const styles = useStyles();
	const [height, setHeight] = useState(ROOMY_SCENE_HEIGHT);
	const tight = height < ROOMY_SCENE_HEIGHT;
	const exchange = currentExchange(entries);
	const latest = exchange.at(-1);
	const recap = !playing && exchange.length > 1;
	const earlierCount = earlierLineCount(height);
	const earlier = earlierCount > 0 ? exchange.slice(0, -1).slice(-earlierCount) : [];
	return <View style={styles.scene} accessibilityLiveRegion="polite" testID="fight-scene" onLayout={(event): void => setHeight(event.nativeEvent.layout.height)}>
		{latest ? null : <SceneOpening ownTurn={ownTurn} />}
		{recap ? <ExchangeRecap entries={exchange} /> : null}
		{latest && !recap
			? <>
				{earlier.length > 0 ? <View style={styles.earlier}>{earlier.map(record => <ExchangeLine key={record.sequence} record={record} />)}</View> : null}
				<SceneEvent key={latest.sequence} record={latest} landed={landed} tight={tight} />
			</>
			: null}
		{opponentThinking ? <OpponentThinking /> : null}
	</View>;
}
