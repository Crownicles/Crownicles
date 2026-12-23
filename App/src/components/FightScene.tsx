import {
	ReactNode, useEffect, useState
} from "react";
import {
	Animated, Easing, LayoutChangeEvent, Text, View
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
	currentExchange, FightHeadline, fighterDisplayName, fightEntryTitle, fightHeadline, fightImpactLabel, fightStory
} from "@/src/display/Fight";
import {
	EarlierEvents, EXCHANGE_LINE_HEIGHT, ExchangeRecap, OutcomeBadge
} from "@/src/components/FightExchange";
import { i18n } from "@/src/translations/i18n";

/** Room under which the scene lies on one line, the number beside the action: a small phone, or a long list of attacks. */
const ROOMY_SCENE_HEIGHT = 180;
const EMBLEM = {
	roomy: 48, tight: 26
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
	story: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.muted, textAlign: "center"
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

type EventPartProps = {
	record: FightLogRecord; tight: boolean;
};

/** Slides the action being played into place; one already played is there at once. */
function useSceneEntrance(settled: boolean): Animated.Value {
	const [shown] = useState(() => new Animated.Value(settled ? 1 : 0));
	useEffect(() => {
		Animated.timing(shown, {
			toValue: 1, duration: ENTRANCE.durationMs, easing: Easing.out(Easing.cubic), useNativeDriver: true
		}).start();
	}, [shown]);
	return shown;
}

function EventNaming({
	record: { entry }, tight
}: EventPartProps): ReactNode {
	const styles = useStyles();
	return <>
		<FightEventIcon entry={entry} size={tight ? EMBLEM.tight : EMBLEM.roomy} />
		<View style={[styles.naming, tight && styles.namingTight]}>
			<Text style={styles.actor} numberOfLines={1}>{fighterDisplayName(entry.fighter)}</Text>
			<Text style={styles.title} numberOfLines={tight ? 1 : 2}>{fightEntryTitle(entry)}</Text>
		</View>
	</>;
}

function EventStory({
	record, tight
}: EventPartProps): ReactNode {
	const styles = useStyles();
	const story = fightStory(record.entry);
	return story
		? <FightNarrative style={styles.story} numberOfLines={tight ? STORY_LINES.tight : STORY_LINES.roomy}>{story}</FightNarrative>
		: null;
}

/** The action being played, or the last one: who, what, and what it did. */
function SceneEvent({
	record, landed, tight
}: EventPartProps & { landed: boolean }): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const shown = useSceneEntrance(still || landed);
	const {
		headline, others
	} = fightHeadline(record.entry);
	const held = landed ? undefined : styles.held;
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
		<View style={tight ? styles.line : styles.event}>
			<EventNaming record={record} tight={tight} />
			<View style={styles.line}>
				{headline ? <HitNumber headline={headline} landed={landed} tight={tight} /> : null}
				<View style={held}><OutcomeBadge record={record} /></View>
			</View>
		</View>
		<EventStory record={record} tight={tight} />
		<View style={held}><FightEffectChips effects={others} centered /></View>
	</Animated.View>;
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
	return Math.max(0, Math.floor((height - ROOMY_SCENE_HEIGHT) / EXCHANGE_LINE_HEIGHT));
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
	const measure = (event: LayoutChangeEvent): void => setHeight(event.nativeEvent.layout.height);
	const tight = height < ROOMY_SCENE_HEIGHT;
	const exchange = currentExchange(entries);
	const latest = exchange.at(-1);
	if (!playing && exchange.length > 1) {
		return <View style={styles.scene} accessibilityLiveRegion="polite" testID="fight-scene" onLayout={measure}>
			<ExchangeRecap entries={exchange} />
			{opponentThinking ? <OpponentThinking /> : null}
		</View>;
	}
	return <View style={styles.scene} accessibilityLiveRegion="polite" testID="fight-scene" onLayout={measure}>
		<EarlierEvents entries={exchange.slice(0, -1)} room={earlierLineCount(height)} />
		{latest
			? <SceneEvent key={latest.sequence} record={latest} landed={landed} tight={tight} />
			: <SceneOpening ownTurn={ownTurn} />}
		{opponentThinking ? <OpponentThinking /> : null}
	</View>;
}
