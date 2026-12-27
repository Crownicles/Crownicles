import {
	ReactNode, useEffect, useRef, useState
} from "react";
import {
	Animated, Easing, ScrollView, ScrollViewInstance, StyleProp, Text, View, ViewStyle
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { FightEventIcon } from "@/src/components/FightDetails";
import { formatNumber } from "@/src/display/Amounts";
import { joinFacts } from "@/src/display/Facts";
import { fightEntryTitle } from "@/src/display/Fight";
import {
	BlowFigure, FightBlow, FightEmphasis, fightBlow
} from "@/src/display/FightExchange";
import {
	fightCue, FightSide
} from "@/src/display/FightMotion";
import { petName } from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";

const ENTRANCE = {
	durationMs: 260, rise: 12
} as const;
const HIT_POP = {
	from: 1.35, friction: 5, tension: 140
} as const;
const EMBLEM = {
	loud: 32, major: 25, minor: 20
} as const;

/** The corner a bubble speaks from stays sharp. */
const TAIL_RADIUS = 5;
const EMPHASIS_LABELS: Readonly<Record<FightEmphasis, string>> = {
	critical: "app:battle.criticalHit", knockout: "app:battle.knockout"
};

const useStyles = createStyles(colors => ({
	list: {
		flex: 1, alignSelf: "stretch"
	},
	content: {
		flexGrow: 1, justifyContent: "center", gap: 5, paddingVertical: Theme.spacing.xs
	},
	bubble: {
		maxWidth: "94%", flexDirection: "row", alignItems: "center", gap: 10, minHeight: 38, paddingVertical: Theme.spacing.xs, paddingHorizontal: Theme.spacing.md, borderRadius: 18
	},
	self: {
		alignSelf: "flex-end", borderBottomRightRadius: TAIL_RADIUS, backgroundColor: colors.blueWash
	},
	opponent: {
		alignSelf: "flex-start", borderBottomLeftRadius: TAIL_RADIUS, backgroundColor: colors.redWash
	},
	minor: {
		minHeight: 28, paddingVertical: 2, borderRadius: Theme.radius
	},
	loud: { minHeight: 56 },

	/** One line per event, when the stage has little room. */
	tight: {
		minHeight: 28, paddingVertical: 2, borderRadius: Theme.radius
	},
	loudSelf: { backgroundColor: colors.blueInk },
	loudOpponent: { backgroundColor: colors.redInk },
	pastIcon: { opacity: 0.6 },
	body: { flexShrink: 1 },
	bodyTight: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm
	},
	title: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.bodySmall, lineHeight: 17, flexShrink: 1, color: colors.ink
	},
	pastTitle: { color: colors.muted },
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
	numberLoud: {
		fontSize: 36, lineHeight: 41
	},
	loss: { color: colors.redInk },
	gain: { color: colors.greenInk }
}));

function figureLabel({
	amount, gain
}: BlowFigure): string {
	return gain ? `+${formatNumber(amount)}` : formatNumber(amount);
}

/** Bursts in as the blow lands; one already told is simply there. */
function HitNumber({
	figure, small, loud, settled
}: {
	figure: BlowFigure; small: boolean; loud: boolean; settled: boolean;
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
		loud && !small && styles.numberLoud,
		figure.gain && styles.gain,
		!figure.gain && figure.side === "self" && styles.loss,
		loud && styles.onColour,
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

type BubbleContext = {
	opponentName: string; tight: boolean;
};
type BubbleTexts = {
	title: string; emphasis: string | null; detail: string | null;
};

function bubbleTexts(record: FightLogRecord, blow: FightBlow, {
	landed, opponentName, tight
}: BubbleContext & { landed: boolean }): BubbleTexts {
	const { pet } = record.entry;
	const outcome = landed ? blow.outcome : null;
	const detail = blow.minor ? outcome : outcome ?? aimedAt(record, opponentName);
	return {
		title: pet ? petName(pet) : fightEntryTitle(record.entry),
		emphasis: landed && blow.emphasis ? i18n.t(EMPHASIS_LABELS[blow.emphasis]) : null,

		// On a single line, the number says enough; without one, the words are all there is.
		detail: tight && blow.figure ? null : detail
	};
}

function BubbleBody({
	texts, loud, current, tight
}: {
	texts: BubbleTexts; loud: boolean; current: boolean; tight: boolean;
}): ReactNode {
	const styles = useStyles();
	const onColour = loud && styles.onColour;
	return <View style={[styles.body, tight && styles.bodyTight]}>
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[
			styles.title,
			!current && styles.pastTitle,
			onColour
		]} numberOfLines={1}>{texts.title}</Text>
		{texts.emphasis ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.emphasis, onColour]} numberOfLines={1}>{texts.emphasis}</Text> : null}
		{texts.detail ? <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={[styles.detail, onColour]} numberOfLines={current && !tight ? 2 : 1}>{texts.detail}</Text> : null}
	</View>;
}

function emblemSize(minor: boolean, loud: boolean): number {
	if (loud) {
		return EMBLEM.loud;
	}
	return minor ? EMBLEM.minor : EMBLEM.major;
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
}: FightBlow, {
	loud, tight
}: {
	loud: boolean; tight: boolean;
}): StyleProp<ViewStyle> {
	const tint = SIDE_STYLES[side];
	return [
		styles.bubble,
		minor && styles.minor,
		styles[tint.quiet],
		loud && [styles.loud, styles[tint.loud]],
		tight && styles.tight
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

/** One event, on the side of whoever caused it. A critical or the last blow fills it with colour. */
function Bubble({
	record, landed, current, opponentName, tight
}: BubbleContext & {
	record: FightLogRecord; landed: boolean; current: boolean;
}): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const [settled] = useState(landed);
	const shown = useEntrance(still || settled);
	const blow = fightBlow(record);
	const texts = bubbleTexts(record, blow, {
		landed, opponentName, tight
	});
	const loud = texts.emphasis !== null;

	// Its side and its colour say on whom it lands; a screen reader has only the words.
	const target = blow.minor ? null : aimedAt(record, opponentName);
	const small = blow.minor || tight;
	const figure = landed ? blow.figure : null;
	return <Animated.View
		accessible
		accessibilityLabel={joinFacts([
			texts.title,
			target,
			texts.emphasis,
			texts.detail === target ? null : texts.detail,
			figure && figureLabel(figure)
		])}
		testID={`fight-bubble-${blow.side}`}
		style={[
			bubbleStyle(styles, blow, {
				loud, tight
			}),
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
		<View style={!current && !loud && styles.pastIcon}><FightEventIcon entry={record.entry} size={emblemSize(small, loud && !tight)} /></View>
		<BubbleBody texts={texts} loud={loud} current={current} tight={tight} />
		{figure ? <HitNumber figure={figure} small={small} loud={loud} settled={settled} /> : null}
	</Animated.View>;
}

/** The exchange as a conversation: the player's doings on the right, the opponent's on the left, the latest at the bottom. */
export function FightBubbles({
	records, landed, playing, ...context
}: BubbleContext & {
	records: FightLogRecord[];
	landed: boolean;

	/** An event is being played: those before it step back. */
	playing: boolean;
}): ReactNode {
	const styles = useStyles();
	const scroll = useRef<ScrollViewInstance>(null);
	const last = records.at(-1);
	return <ScrollView
		ref={scroll}
		style={styles.list}
		contentContainerStyle={styles.content}
		showsVerticalScrollIndicator={false}
		onContentSizeChange={(): void => scroll.current?.scrollToEnd({ animated: true })}
		testID="fight-bubbles"
	>{records.map(record => <Bubble
			key={record.sequence}
			record={record}
			landed={landed || record !== last}
			current={!playing || record === last}
			{...context}
		/>)}</ScrollView>;
}
