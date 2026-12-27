import {
	Fragment, memo, ReactNode, useEffect, useRef, useState
} from "react";
import {
	Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewInstance, StyleProp, StyleSheet, Text, View, ViewStyle
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import { fightStoriesPreference } from "@/src/preferences/FightPreference";
import { useSwitchedOn } from "@/src/preferences/SwitchPreference";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { PageFade } from "@/src/design/PageFade";
import { createStyles } from "@/src/design/ThemeContext";
import { useLargeText } from "@/src/design/useLargeText";
import { FightEventIcon } from "@/src/components/FightDetails";
import { FightNarrative } from "@/src/components/FightNarrative";
import { formatNumber } from "@/src/display/Amounts";
import { joinFacts } from "@/src/display/Facts";
import {
	blowName, fightStory
} from "@/src/display/Fight";
import {
	BlowFigure, FightBlow, FightEmphasis, FightExchange, FIGHT_EMPHASES, fightBlow, fightExchanges, isOwnMove
} from "@/src/display/FightExchange";
import {
	fightCue, FightSide
} from "@/src/display/FightMotion";
import { plainStory } from "@/src/display/Markdown";
import { i18n } from "@/src/translations/i18n";

const ENTRANCE = {
	durationMs: 260, rise: 12
} as const;
const HIT_POP = {
	from: 1.35, friction: 5, tension: 140
} as const;
const EMBLEM = {
	major: 24, minor: 20
} as const;

/** Closer than this to its end, the thread is read from its end. */
const AT_END = 24;
const FADE_HEIGHT = 22;

/** The corner a bubble speaks from stays sharp. */
const TAIL_RADIUS = 5;
const EMPHASIS_LABELS: Readonly<Record<FightEmphasis, string>> = {
	critical: "app:battle.criticalHit", knockout: "app:battle.knockout"
};

const useStyles = createStyles(colors => ({
	thread: {
		flex: 1, alignSelf: "stretch"
	},
	content: {
		flexGrow: 1, justifyContent: "flex-end", gap: 5, paddingVertical: Theme.spacing.xs
	},

	/** Within a page which scrolls already. */
	laidOut: {
		alignSelf: "stretch", gap: 5
	},
	fade: {
		position: "absolute", top: 0, left: 0, right: 0, height: FADE_HEIGHT, transform: [{ rotate: "180deg" }]
	},
	turn: {
		alignSelf: "center", paddingTop: Theme.spacing.xs, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, lineHeight: 16, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	missingStart: { textAlign: "center" },
	bubble: {
		maxWidth: "94%", flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, minHeight: 36, paddingVertical: Theme.spacing.xs, paddingHorizontal: Theme.spacing.md, borderRadius: 18
	},
	self: {
		alignSelf: "flex-end", borderBottomRightRadius: TAIL_RADIUS, backgroundColor: colors.blueWash
	},
	opponent: {
		alignSelf: "flex-start", borderBottomLeftRadius: TAIL_RADIUS, backgroundColor: colors.redWash
	},
	minor: {
		minHeight: 28, paddingVertical: 3, borderRadius: Theme.radius
	},
	loudSelf: { backgroundColor: colors.blueInk },
	loudOpponent: { backgroundColor: colors.redInk },
	iconPast: { opacity: 0.6 },

	/** Any paler, a figure in colour could no longer be read on its bubble. */
	numberPast: { opacity: 0.8 },
	body: { flexShrink: 1 },
	title: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.bodySmall, lineHeight: 17, flexShrink: 1, color: colors.ink
	},
	story: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.bodySmall, lineHeight: 17, flexShrink: 1, color: colors.ink
	},
	past: { color: colors.muted },
	emphasis: {
		fontFamily: Theme.fonts.extraBold, fontSize: 17, lineHeight: 20, flexShrink: 0, textTransform: "uppercase"
	},
	detail: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: 15, flexShrink: 1, color: colors.muted
	},

	/** Written on a full colour, whatever the theme. */
	onColour: { color: colors.paper },
	number: {
		fontFamily: Theme.fonts.extraBold, fontSize: 24, lineHeight: 28, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	numberMinor: {
		fontSize: 19, lineHeight: 22
	},
	loss: { color: colors.redInk },
	gain: { color: colors.greenInk }
}));

function figureLabel({
	amount, gain
}: BlowFigure): string {
	return gain ? `+${formatNumber(amount)}` : formatNumber(amount);
}

type BubbleTone = {

	/** Filled with colour, for a blow to remember. */
	loud: boolean;

	/** From an earlier exchange: it steps back. */
	past: boolean;
};

/** Bursts in as the blow lands; one already told is simply there. */
function HitNumber({
	figure, small, tone, settled
}: {
	figure: BlowFigure; small: boolean; tone: BubbleTone; settled: boolean;
}): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [pop] = useState(() => new Animated.Value(still || settled ? 1 : HIT_POP.from));
	useEffect(() => {
		Animated.spring(pop, {
			toValue: 1, friction: HIT_POP.friction, tension: HIT_POP.tension, useNativeDriver: true
		}).start();
	}, [pop]);
	return <Animated.Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} testID="fight-bubble-number" style={[
		styles.number,
		small && styles.numberMinor,
		figure.gain && styles.gain,
		!figure.gain && figure.side === "self" && styles.loss,
		tone.loud && styles.onColour,
		tone.past && styles.numberPast,
		{ transform: [{ scale: pop }] }
	]}>{figureLabel(figure)}</Animated.Text>;
}

/** Whom an action is aimed at, until what it does is known. */
function aimedAt(record: FightLogRecord, opponentName: string): string | null {
	const {
		actor, target, periodic
	} = fightCue(record.entry);
	if (periodic || target === actor) {
		return null;
	}
	return target === "self" ? i18n.t("app:battle.target.self") : i18n.t("app:battle.target.opponent", { name: opponentName });
}

type BubbleTexts = {

	/** The name of the event, which its sentence replaces once it has landed. */
	title: string | null;
	story: string | null;

	/** In a word, the knockout, or the critical no sentence tells. */
	emphasis: string | null;
	detail: string | null;
};

function bubbleTexts(record: FightLogRecord, blow: FightBlow, landed: boolean, opponentName: string): BubbleTexts {
	const story = landed ? blow.story : null;
	const { usedFightActionId } = record.entry;

	// The sentence only knows the action really played, not the one the fighter had chosen.
	const substituted = usedFightActionId !== undefined && usedFightActionId !== record.entry.fightActionId;
	return {
		title: story && !substituted ? null : blowName(record.entry),
		story,
		emphasis: landed && blow.emphasis && (!story || blow.emphasis === FIGHT_EMPHASES.KNOCKOUT) ? i18n.t(EMPHASIS_LABELS[blow.emphasis]) : null,
		detail: landed ? blow.outcome : blow.minor ? null : aimedAt(record, opponentName)
	};
}

function BubbleBody({
	texts, tone
}: {
	texts: BubbleTexts; tone: BubbleTone;
}): ReactNode {
	const styles = useStyles();
	const colour = tone.loud ? styles.onColour : tone.past && styles.past;
	return <View style={styles.body}>
		{texts.title ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.title, colour]} numberOfLines={1}>{texts.title}</Text> : null}
		{texts.story
			? <FightNarrative maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.story, colour]} strongStyle={[styles.title, colour]}>{texts.story}</FightNarrative>
			: null}
		{texts.emphasis ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.emphasis, colour]} numberOfLines={1}>{texts.emphasis}</Text> : null}
		{texts.detail ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.detail, tone.loud && styles.onColour]}>{texts.detail}</Text> : null}
	</View>;
}

const SIDE_STYLES = {
	self: {
		quiet: "self", loud: "loudSelf"
	},
	opponent: {
		quiet: "opponent", loud: "loudOpponent"
	}
} as const satisfies Record<FightSide, object>;

function bubbleStyle(styles: ReturnType<typeof useStyles>, {
	side, minor
}: FightBlow, loud: boolean): StyleProp<ViewStyle> {
	const tint = SIDE_STYLES[side];
	return [
		styles.bubble,
		minor && styles.minor,
		styles[tint.quiet],
		loud && styles[tint.loud]
	];
}

/** Slides a bubble into place; one already told is there at once. */
function useEntrance(settled: boolean): Animated.Value {
	const [shown] = useState(() => new Animated.Value(settled ? 1 : 0));
	useEffect(() => {
		Animated.timing(shown, {
			toValue: 1, duration: ENTRANCE.durationMs, easing: Easing.out(Easing.cubic), useNativeDriver: true
		}).start();
	}, [shown]);
	return shown;
}

/** Its side and its colour say whose doing it is, on whom it lands, and how hard; a screen reader has only the words. */
function spokenBubble({
	record, blow, texts, figure, opponentName
}: {
	record: FightLogRecord; blow: FightBlow; texts: BubbleTexts; figure: BlowFigure | null; opponentName: string;
}): string {
	const target = blow.minor ? null : aimedAt(record, opponentName);
	return joinFacts([
		texts.title,
		texts.story && plainStory(fightStory(record.entry, record.sequence, true) ?? texts.story),
		target,
		figure && blow.emphasis && i18n.t(EMPHASIS_LABELS[blow.emphasis]),
		texts.detail === target ? null : texts.detail,
		figure && figureLabel(figure)
	]);
}

type BubbleProps = {
	record: FightLogRecord;
	landed: boolean;
	past: boolean;
	opponentName: string;

	/** Whether the great blows are told, or only named. */
	told: boolean;
};

/** One event, on the side of whoever caused it. A critical or the last blow fills it with colour. */
function BubbleOf({
	record, landed, past, opponentName, told
}: BubbleProps): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [settled] = useState(landed);
	const shown = useEntrance(still || settled);
	const blow = fightBlow(record, told);
	const texts = bubbleTexts(record, blow, landed, opponentName);
	const tone: BubbleTone = {
		loud: landed && !past && blow.emphasis !== null, past
	};
	const figure = landed ? blow.figure : null;
	return <Animated.View
		accessible
		accessibilityLabel={spokenBubble({
			record, blow, texts, figure, opponentName
		})}
		testID={`fight-bubble-${blow.side}`}
		style={[
			bubbleStyle(styles, blow, tone.loud),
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
		<View style={past && styles.iconPast}><FightEventIcon entry={record.entry} size={blow.minor ? EMBLEM.minor : EMBLEM.major} onColour={tone.loud} /></View>
		<BubbleBody texts={texts} tone={tone} />
		{figure ? <HitNumber figure={figure} small={blow.minor} tone={tone} settled={settled} /> : null}
	</Animated.View>;
}

/** A long fight keeps its bubbles: only those which change are drawn again. */
const Bubble = memo(BubbleOf);

type ThreadProps = {
	records: FightLogRecord[];
	landed: boolean;
	opponentName: string;
};

function Exchange({
	exchange, past, last, landed, opponentName, told
}: Omit<ThreadProps, "records"> & {
	exchange: FightExchange; past: boolean; last: FightLogRecord | undefined; told: boolean;
}): ReactNode {
	const styles = useStyles();
	return <>
		{exchange.turn === undefined ? null : <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.turn}>{i18n.t("app:battle.shortTurn", { turn: exchange.turn })}</Text>}
		{exchange.records.map(record => <Bubble
			key={record.sequence}
			record={record}
			landed={landed || record !== last}
			past={past}
			opponentName={opponentName}
			told={told}
		/>)}
	</>;
}

/** How far from its end the thread was left. */
function isAtEnd({
	contentOffset, contentSize, layoutMeasurement
}: NativeScrollEvent): boolean {
	return contentSize.height - layoutMeasurement.height - contentOffset.y < AT_END;
}

/** It follows what happens, but waits for a player who went back up to read. */
function Thread({
	ownMoves, ownTurn, children
}: {
	ownMoves: number; ownTurn: boolean; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const scroll = useRef<ScrollViewInstance>(null);
	const following = useRef(true);

	/** The thread also moves by itself: only the throw of a finger says where the player wants to be. */
	const thrown = useRef(false);
	const follow = (): void => {
		if (following.current) {
			scroll.current?.scrollToEnd({ animated: true });
		}
	};
	const settle = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>): void => {
		if (thrown.current) {
			following.current = isAtEnd(nativeEvent);
		}
	};

	// Whatever they were reading, the player needs the latest blows once they play or have to.
	useEffect(() => {
		following.current = true;
		thrown.current = false;
		scroll.current?.scrollToEnd({ animated: true });
	}, [ownMoves, ownTurn]);
	return <View style={styles.thread}>
		<ScrollView
			ref={scroll}
			style={StyleSheet.absoluteFill}
			contentContainerStyle={styles.content}
			showsVerticalScrollIndicator={false}
			onContentSizeChange={follow}
			onLayout={follow}
			onScrollBeginDrag={(): void => {
				thrown.current = true;
				following.current = false;
			}}
			onScrollEndDrag={settle}
			onMomentumScrollEnd={(event): void => {
				settle(event);
				thrown.current = false;
			}}
			testID="fight-bubbles"
		>{children}</ScrollView>
		<View pointerEvents="none" style={styles.fade}><PageFade rise={0} solidFrom={1} ground="paper" /></View>
	</View>;
}

/**
 * The whole fight as a conversation: the player's doings on the right, the opponent's on the left, the latest at the bottom.
 * In large text the page scrolls already: only the exchange going on is laid in it, and the journal keeps the rest.
 */
export function FightBubbles({
	records, resumed, ownTurn, ...context
}: ThreadProps & {
	resumed: boolean; ownTurn: boolean;
}): ReactNode {
	const styles = useStyles();
	const large = useLargeText();
	const told = useSwitchedOn(fightStoriesPreference);
	const exchanges = fightExchanges(records);
	const current = exchanges.at(-1);
	const drawn = (large ? exchanges.slice(-1) : exchanges).map(exchange => <Fragment key={exchange.records[0].sequence}>
		<Exchange exchange={exchange} past={exchange !== current} last={records.at(-1)} told={told} {...context} />
	</Fragment>);
	const start = resumed && (!large || exchanges.length === 1)
		? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.turn, styles.missingStart]}>{i18n.t("app:battle.resumed")}</Text>
		: null;
	return large
		? <View style={styles.laidOut} testID="fight-bubbles">{start}{drawn}</View>
		: <Thread ownMoves={records.filter(isOwnMove).length} ownTurn={ownTurn}>{start}{drawn}</Thread>;
}
