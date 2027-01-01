import {
	ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState
} from "react";
import {
	AccessibilityProps, Animated, ActivityIndicator, Easing, ModalProps, Platform,
	Pressable, StyleSheet, Switch, Text, TextStyle, View, ViewStyle
} from "react-native";
import { NativeWindow } from "@/src/design/NativeWindow";
import { NotificationFeedbackType } from "expo-haptics";
import { Haptics } from "@/src/design/Haptics";
import {
	Sound, Sounds
} from "@/src/audio/Sounds";
import { soundOfStory } from "@/src/audio/StorySounds";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	useDeclarePassingMessage, useToastQueue
} from "@/src/design/ToastQueue";
import { UnitIcon } from "@/src/components/UnitIcon";
import {
	Check, ArrowRight, ChevronDown, ChevronRight, CircleAlert, LucideIcon
} from "@/src/design/FightIcons";
import {
	CountBadge, oneWordFit, PendingMotion, Screen, usePressMotion
} from "@/src/design/Primitives";
import { SwipeBack } from "@/src/design/SwipeBack";
import { StoryText } from "@/src/design/Story";
import { WINDOW_WIDTH } from "@/src/design/Layout";
import {
	BRAND_COLORS, Palette, Theme
} from "@/src/design/Theme";
import {
	splitLeadingEmoji, TwemojiText
} from "@/src/design/TwemojiText";
import { spokenText } from "@/src/design/SpokenText";
import { unitName } from "@/src/display/Units";
import { useLargeText } from "@/src/design/useLargeText";
import { choiceRole } from "@/src/design/ChoiceRole";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, styleGroup, useColors
} from "@/src/design/ThemeContext";
import { BottomSheet } from "@/src/design/BottomSheet";
import {
	SURFACES, SurfaceProvider, useSurface
} from "@/src/design/Surface";

/**
 * The grammar every detail screen is written in: an identity banner, a row of figures, a dark
 * call to action that says beforehand why it cannot be pressed, and expandable lists.
 */

/** Round at both ends on one line, without its corners biting into the words of several. */
const BANNER_RADIUS = 32;

/** The back button is tapped on more than its line, without pushing the page down. */
const BACK_OVERHANG = 5;

const identityStylesOf = styleGroup(colors => ({
	surface: {
		flex: 1, backgroundColor: colors.paper
	},
	standing: {
		paddingBottom: Theme.spacing.xl, gap: Theme.spacing.lg
	},
	identity: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.lg
	},
	emblem: {
		width: 64, height: 64, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderRadius: Theme.radius
	},

	/** A sheet is white already: there the emblem stands out in grey. */
	emblemOnSheet: { backgroundColor: colors.wash },
	body: {
		flex: 1, minWidth: 0, gap: 3
	},
	identityStacked: {
		flexDirection: "column", alignItems: "flex-start", gap: Theme.spacing.md
	},
	bodyStacked: {
		alignSelf: "stretch", gap: 3
	},
	caption: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	title: {
		fontFamily: Theme.fonts.extraBold, fontSize: 23, lineHeight: 29, color: colors.ink
	},
	chevron: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.chevron, color: colors.faint
	}
}));

const bannerStylesOf = styleGroup(colors => ({
	// Aligned on the numbers: a caption running over two lines must not push its own down.
	figures: {
		flexDirection: "row", alignItems: "flex-end", paddingTop: Theme.spacing.sm, paddingBottom: Theme.spacing.lg
	},
	figuresInCard: {
		paddingVertical: Theme.spacing.lg, paddingHorizontal: Theme.spacing.md
	},
	figure: {
		flex: 1, minWidth: 0, gap: 6
	},
	figureSingle: {
		alignItems: "center", justifyContent: "space-between"
	},
	figureEnd: { alignItems: "flex-end" },
	figureEndCaption: { textAlign: "right" },
	figuresStacked: {
		flexDirection: "column", alignItems: "stretch", gap: Theme.spacing.md
	},
	figureStacked: { gap: 6 },
	figuresNamed: {
		alignItems: "flex-start", gap: Theme.spacing.md
	},
	figureFitted: {
		flexShrink: 0, gap: 6
	},
	figureName: { flexShrink: 1 },
	figureValue: {
		flexDirection: "row", alignItems: "center", gap: 4
	},
	figureAmount: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.title, color: colors.ink
	},

	/** Kept off words: it would spread their hyphens as wide as a digit. */
	figureDigits: { fontVariant: ["tabular-nums"] },
	banner: {
		minHeight: 52, paddingHorizontal: Theme.spacing.xl, paddingVertical: Theme.spacing.md, borderRadius: BANNER_RADIUS, backgroundColor: colors.ink, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md
	},
	bannerQuiet: {
		backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line
	},
	bannerDanger: { backgroundColor: colors.redInk },
	bannerDangerDetail: { color: colors.paper },
	bannerQuietLabel: { color: colors.ink },
	bannerQuietDetail: { color: colors.muted },
	bannerIcon: {
		width: 24, height: 24, alignItems: "center", justifyContent: "center"
	},
	bannerLabelBox: { flex: 1 },
	bannerLabel: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.button, lineHeight: Theme.lineHeight.body, color: colors.paper
	},
	bannerDetail: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.mutedOnInk
	},
	notice: {
		gap: Theme.spacing.xs, marginBottom: Theme.spacing.lg, padding: Theme.spacing.lg, borderRadius: Theme.radius, backgroundColor: colors.goldWash
	},
	noticeDanger: { backgroundColor: colors.redWash },
	noticeWithIcon: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md
	},
	noticeWords: {
		flex: 1, gap: Theme.spacing.xs
	},
	noticeText: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.ink
	},
	lock: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, paddingTop: Theme.spacing.md
	},
	lockInRow: { paddingTop: 0 },
	lockText: {
		flex: 1, fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	lockRefusal: { color: colors.redInk },
	disabled: { opacity: 0.5 },
	pressed: { opacity: 0.7 }
}));

const listStylesOf = styleGroup(colors => ({

	/** Rows sit together on one card: the card and the spacing group them, no rule is drawn between them. */
	list: {
		backgroundColor: colors.paper, borderRadius: Theme.radius, overflow: "hidden"
	},

	/** On a page, the actions under a list keep the distance a sheet's spacing gives them there. */
	actionStack: {
		marginTop: Theme.spacing.md, gap: Theme.spacing.sm
	},
	choice: {
		paddingTop: Theme.spacing.md, paddingBottom: Theme.spacing.xs, paddingHorizontal: Theme.spacing.md, borderLeftWidth: 3, borderLeftColor: "transparent"
	},
	entryHeader: {
		minHeight: 72, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, paddingVertical: Theme.spacing.md, paddingHorizontal: Theme.spacing.md, borderLeftWidth: 3, borderLeftColor: "transparent"
	},
	expanded: { backgroundColor: colors.wash },
	compact: { minHeight: Theme.dimensions.compactRowMinHeight },
	highlighted: { borderLeftColor: colors.green },

	/** Only the drawing fades: words at half their contrast could not be read, the reason of the lock among them. */
	dimmedEmblem: { opacity: 0.45 },
	dimmedLabel: { color: colors.muted },
	entryEmblem: {
		width: 32, height: 32, flexShrink: 0, alignItems: "center", justifyContent: "center"
	},
	entryBelow: { alignItems: "flex-start" },
	gains: {
		flexDirection: "row", flexWrap: "wrap", columnGap: Theme.spacing.md, rowGap: 2, marginTop: 2
	},
	gain: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.xs
	},
	gainText: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	entryLabel: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	choiceAction: {
		minHeight: Theme.dimensions.choiceMinHeight, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, paddingVertical: Theme.spacing.sm, paddingHorizontal: Theme.spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: Theme.radius, backgroundColor: colors.paper
	},
	choiceEmblem: {
		width: Theme.dimensions.choiceEmblem, height: Theme.dimensions.choiceEmblem, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: Theme.pillRadius, backgroundColor: colors.goldWash
	},
	choiceActionLabel: {
		flex: 1, minWidth: 0
	},

	/** The picture touches the edges of its button: the words keep the vertical padding instead. */
	choiceWithScenery: {
		paddingVertical: 0, paddingLeft: 0, overflow: "hidden"
	},
	choiceScenery: {
		width: Theme.dimensions.choiceScenery, flexShrink: 0, alignSelf: "stretch"
	},
	choiceSceneryLabel: { paddingVertical: Theme.spacing.sm },
	dangerLabel: { color: colors.redInk },
	detailHead: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md
	},
	back: {
		alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: Theme.spacing.xs, minHeight: Theme.dimensions.touchTarget, marginLeft: -Theme.spacing.xs, paddingRight: Theme.spacing.md, marginTop: -BACK_OVERHANG, marginBottom: Theme.spacing.lg - BACK_OVERHANG
	},
	backLabel: {
		color: colors.ink, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.body
	},

	/** The icon set only ships a downward chevron; a quarter turn points it back. */
	backChevron: { transform: [{ rotate: "90deg" }] }
}));

const factStylesOf = styleGroup(colors => ({
	/** React Native stands a switch at the top of its row unless told otherwise. */
	switch: { alignSelf: "center" },
	fact: {
		minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Theme.spacing.md, paddingVertical: Theme.spacing.md, paddingHorizontal: Theme.spacing.md
	},

	factStacked: {
		flexDirection: "column", alignItems: "flex-start", gap: Theme.spacing.xs
	},
	factLabelStacked: { width: "100%" },

	// TwemojiText applies textStyle to its inner Text: a flex there would stretch the line to the full row.
	factLabelBox: {
		flex: 1, minWidth: 0
	},
	factLabel: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	factValue: {
		flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4
	},
	factAmount: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink, fontVariant: ["tabular-nums"], textAlign: "right"
	},
	factStruck: {
		color: colors.muted, textDecorationLine: "line-through"
	},
	gauge: {
		paddingVertical: Theme.spacing.md, paddingHorizontal: Theme.spacing.md, gap: 6
	},
	gaugeTop: {
		flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Theme.spacing.md
	},
	gaugeValue: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	gaugeTrack: {
		height: 5, borderRadius: 999, backgroundColor: colors.line, overflow: "hidden"
	},
	gaugeFill: {
		height: "100%", borderRadius: 999
	}
}));

const toastStylesOf = styleGroup(colors => ({
	toastLayer: {
		...StyleSheet.absoluteFill, paddingHorizontal: Theme.spacing.lg
	},
	toastPlace: {
		width: "100%", maxWidth: WINDOW_WIDTH, alignSelf: "center"
	},
	toast: {
		flexDirection: "row",
		alignItems: "center",
		gap: Theme.spacing.md,
		paddingVertical: Theme.spacing.md,
		paddingHorizontal: Theme.spacing.lg,
		borderRadius: Theme.radius,
		backgroundColor: colors.ink,
		shadowColor: colors.shadow,
		shadowOpacity: 0.25,
		shadowRadius: 14,
		shadowOffset: {
			width: 0, height: 6
		},
		elevation: 8
	},
	toastEmblem: {
		width: 40, height: 40, flexShrink: 0, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper
	},
	toastTitle: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.paper
	},
	toastSubtitle: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.mutedOnInk
	},
	toastAmount: {
		fontFamily: Theme.fonts.extraBold, fontSize: Theme.fontSize.title, color: colors.paper, fontVariant: ["tabular-nums"]
	}
}));

const effectStylesOf = styleGroup(colors => ({
	effects: {
		flexDirection: "row", flexWrap: "wrap", gap: Theme.spacing.sm
	},
	effectsCentered: { justifyContent: "center" },
	effect: {
		maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingLeft: Theme.spacing.sm, paddingRight: Theme.spacing.md, borderRadius: Theme.pillRadius
	},
	effectLabel: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	effectValue: {
		flexShrink: 1, fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, fontVariant: ["tabular-nums"]
	},
	effectRows: { gap: Theme.spacing.sm },
	effectRow: {
		minHeight: Theme.dimensions.choiceMinHeight, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, paddingVertical: Theme.spacing.sm, paddingHorizontal: Theme.spacing.md, borderRadius: Theme.radius
	},
	effectDisc: {
		width: Theme.dimensions.choiceEmblem, height: Theme.dimensions.choiceEmblem, flexShrink: 0, alignItems: "center", justifyContent: "center", borderRadius: Theme.pillRadius, backgroundColor: colors.paper
	},
	effectRowName: {
		flexGrow: 1, flexShrink: 1
	},
	effectRowLabel: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	effectRowDetail: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.rowSubtitle, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	effectRowValue: {
		flexShrink: 0, textAlign: "right", fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.sectionHeader, lineHeight: Theme.lineHeight.body, fontVariant: ["tabular-nums"]
	},
	effectGain: { color: colors.greenInk },
	effectLoss: { color: colors.redInk },
	effectNeutral: { color: colors.ink },
	effectGainChip: { backgroundColor: colors.greenWash },
	effectLossChip: { backgroundColor: colors.redWash },
	effectNeutralChip: { backgroundColor: colors.wash }
}));

const cardStylesOf = styleGroup(colors => ({
	journal: {
		marginBottom: Theme.spacing.xl,
		padding: Theme.spacing.xl,
		gap: Theme.spacing.lg,
		borderRadius: Theme.radius,
		backgroundColor: colors.paper,
		shadowColor: colors.shadow,
		shadowOpacity: 0.06,
		shadowRadius: 12,
		shadowOffset: {
			width: 0, height: 4
		},
		elevation: 2
	},
	journalEmblem: {
		width: 44, height: 44, flexShrink: 0, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash
	},

	/** The same entry inside a bottom sheet, which is already the white page. */
	journalPlain: { gap: Theme.spacing.lg },
	journalReading: {
		marginBottom: Theme.spacing.xl, gap: Theme.spacing.lg
	},
	journalByline: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm
	},
	journalBylineTitle: {
		fontSize: Theme.fontSize.bodySmall, color: colors.muted
	},
	journalTitle: {
		flex: 1, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	card: {
		marginBottom: Theme.spacing.xl,
		borderRadius: Theme.radius,
		backgroundColor: colors.paper,
		shadowColor: colors.shadow,
		shadowOpacity: 0.06,
		shadowRadius: 12,
		shadowOffset: {
			width: 0, height: 4
		},
		elevation: 2
	},

	// The shadow lives on the outer view: clipping it there would erase it.
	cardClip: {
		borderRadius: Theme.radius, overflow: "hidden"
	},
	you: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.greenInk
	},
	lineGauge: { paddingTop: Theme.spacing.lg }
}));

const useStyles = createStyles(colors => ({
	...identityStylesOf(colors),
	...bannerStylesOf(colors),
	...listStylesOf(colors),
	...factStylesOf(colors),
	...toastStylesOf(colors),
	...effectStylesOf(colors),
	...cardStylesOf(colors)
}));

type SectionStyles = ReturnType<typeof useStyles>;

/** Why an action cannot be taken, so the screen can say it instead of letting the player find out. */
export type Lock = {
	reason: string; icon?: LucideIcon;
};

/** A picture standing for part of the label, and the words left to read next to it. */
export type ChoiceScenery = {
	picture: ReactNode;
	name: string;
	detail: string;
};

/** What a choice shows before its arrow: its emoji and its words, or its picture and what the picture does not say. */
function ChoiceContent({
	label, scenery
}: {
	label: string; scenery?: ChoiceScenery;
}): ReactNode {
	const styles = useStyles();
	const {
		emoji: leadingEmoji, text
	} = splitLeadingEmoji(label);
	const [name, ...details] = scenery ? [scenery.name, scenery.detail] : text.split("\n");
	return <>
		{scenery ? <View style={styles.choiceScenery}>{scenery.picture}</View> : null}
		{!scenery && leadingEmoji ? <View style={styles.choiceEmblem}><TwemojiIcon emoji={leadingEmoji} size={Theme.fontSize.title} /></View> : null}
		<View style={[styles.choiceActionLabel, scenery && styles.choiceSceneryLabel]}>
			<TwemojiText textStyle={styles.entryLabel}>{name}</TwemojiText>
			{details.length > 0 ? <TwemojiText textStyle={styles.caption}>{details.join("\n")}</TwemojiText> : null}
		</View>
	</>;
}

export function ChoiceAction({
	label, scenery, disabled = false, onPress
}: {

	/** What a choice needs told beyond its name goes on a second line. */
	label: string;

	/** The label is then only read aloud. */
	scenery?: ChoiceScenery;
	disabled?: boolean;
	onPress: () => void;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <Pressable
		accessibilityRole="button"
		accessibilityLabel={label}
		disabled={disabled}
		onPress={(): void => {
			Haptics.selection();
			Sounds.play("press");
			onPress();
		}}
		style={({ pressed }): object[] => [
			styles.choiceAction,
			scenery && styles.choiceWithScenery,
			disabled && styles.disabled,
			pressed && styles.pressed
		].filter(Boolean) as object[]}
	>
		<ChoiceContent label={label} scenery={scenery} />
		<ArrowRight size={18} color={colors.goldInk} />
	</Pressable>;
}

/** A hint only explains what is closed; a refusal says what the player did is wrong, in red. */
export const HINT_TONES = {
	HINT: "hint", REFUSAL: "refusal"
} as const;
export type HintTone = typeof HINT_TONES[keyof typeof HINT_TONES];

/** Whether a consequence helps the player, hurts them, or only tells them something. */
export const EFFECT_TONES = {
	GAIN: "gain", LOSS: "loss", NEUTRAL: "neutral"
} as const;
export type EffectTone = typeof EFFECT_TONES[keyof typeof EFFECT_TONES];

/** One consequence on the player, drawn with the game emoji of what changed: a unit, or any emoji of the game. */
export type Effect = {
	label: string;
	value: string;
	tone: EffectTone;
	unit?: string;
	emoji?: string;

	/** A second line for what has no amount: the figures of an item, where a pet went. */
	detail?: string;
};

const EFFECT_EMBLEM_SIZE = 15;
const EFFECT_ROW_EMBLEM_SIZE = 20;
const EFFECT_TONE_STYLES = {
	[EFFECT_TONES.GAIN]: {
		value: "effectGain", chip: "effectGainChip"
	},
	[EFFECT_TONES.LOSS]: {
		value: "effectLoss", chip: "effectLossChip"
	},
	[EFFECT_TONES.NEUTRAL]: {
		value: "effectNeutral", chip: "effectNeutralChip"
	}
} as const;

function EffectEmblem({
	effect, size
}: {
	effect: Effect; size: number;
}): ReactNode {
	if (effect.unit) {
		return <UnitIcon unit={effect.unit} size={size} />;
	}
	return effect.emoji ? <TwemojiIcon emoji={effect.emoji} size={size} /> : null;
}

/** Chips pop in one after the other, so a list of gains is read one gain at a time. */
const EFFECT_MOTION = {
	staggerMs: 90, popMs: 320, fromScale: 0.6, overshoot: 1.8
} as const;

/** One change popping in at its turn, on the tint of what it does to the player. */
function EffectPop({
	tone, order, still, style, children
}: {
	tone: EffectTone; order: number; still: boolean; style: object; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const [pop] = useState(() => new Animated.Value(still ? 1 : 0));
	useEffect(() => {
		if (still) {
			return;
		}
		Animated.timing(pop, {
			toValue: 1, duration: EFFECT_MOTION.popMs, delay: order * EFFECT_MOTION.staggerMs, easing: Easing.out(Easing.back(EFFECT_MOTION.overshoot)), useNativeDriver: true
		}).start();
	}, [
		pop,
		order,
		still
	]);
	return <Animated.View
		style={[
			style,
			styles[EFFECT_TONE_STYLES[tone].chip],
			{
				opacity: pop,
				transform: [
					{ scale: pop.interpolate({
						inputRange: [0, 1], outputRange: [EFFECT_MOTION.fromScale, 1]
					}) }
				]
			}
		]}
		testID="event-effect"
	>
		{children}
	</Animated.View>;
}

function EffectChip({
	effect, order, still
}: {
	effect: Effect; order: number; still: boolean;
}): ReactNode {
	const styles = useStyles();
	return <EffectPop tone={effect.tone} order={order} still={still} style={styles.effect}>
		<EffectEmblem effect={effect} size={EFFECT_EMBLEM_SIZE} />
		<Text style={styles.effectLabel}>{effect.label}</Text>
		<Text style={[styles.effectValue, styles[EFFECT_TONE_STYLES[effect.tone].value]]}>{effect.value}</Text>
	</EffectPop>;
}

/** Longer than this, a value is words rather than an amount: it cannot stand at the end of a row. */
const AMOUNT_LENGTH = 12;

/**
 * What a row reads: an amount faces its name, words take the place of the name, which then says what they are.
 * An item brings its own emoji at the head of its name.
 */
export function effectRowWords({
	label, value, detail, emoji: ownEmoji
}: Effect): {
	name: string; emoji?: string | undefined; detail?: string | undefined; amount?: string;
} {
	const inWords = value.length > AMOUNT_LENGTH;
	const {
		emoji: nameEmoji, text: name
	} = splitLeadingEmoji(inWords ? value : label);
	const emoji = ownEmoji ?? nameEmoji;
	return inWords
		? {
			name, emoji, detail: label
		}
		: {
			name, emoji, detail, amount: value
		};
}

function EffectRow({
	effect, order, still
}: {
	effect: Effect; order: number; still: boolean;
}): ReactNode {
	const styles = useStyles();
	const {
		name, emoji, detail, amount
	} = effectRowWords(effect);
	const drawn = emoji
		? {
			...effect, emoji
		}
		: effect;
	return <EffectPop tone={effect.tone} order={order} still={still} style={styles.effectRow}>
		{drawn.unit || drawn.emoji ? <View style={styles.effectDisc}><EffectEmblem effect={drawn} size={EFFECT_ROW_EMBLEM_SIZE} /></View> : null}
		<View style={styles.effectRowName}>
			<TwemojiText textStyle={styles.effectRowLabel}>{name}</TwemojiText>
			{detail ? <TwemojiText textStyle={styles.effectRowDetail}>{detail}</TwemojiText> : null}
		</View>
		{amount ? <Text style={[styles.effectRowValue, styles[EFFECT_TONE_STYLES[effect.tone].value]]}>{amount}</Text> : null}
	</EffectPop>;
}

/** What an event brought, once its story is told: a row of its own per change, large enough to be the reward. */
function EffectRows({ items }: { items: Effect[] }): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	return <View style={styles.effectRows}>{items.map((effect, order) => <EffectRow key={effect.label} effect={effect} order={order} still={still} />)}</View>;
}

/** What an event did to the player, one tinted chip per change: green when it helps, red when it hurts. */
export function Effects({
	items, centered = false
}: {
	items: Effect[];

	/** Under a title that is itself centred, in a celebration. */
	centered?: boolean;
}): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	return <View style={[styles.effects, centered && styles.effectsCentered]}>{items.map((effect, order) => <EffectChip key={effect.label} effect={effect} order={order} still={still} />)}</View>;
}

/**
 * An entry of the adventure journal, laid out in the order Discord posts it: whose journal it is
 * with the event's emoji, what the event changed, then the game's own prose.
 */
export function JournalEntry({
	emblem, title, effects, sound, plain = false, reading = false, children
}: {
	emblem?: ReactNode;
	title: string;
	effects: Effect[];

	/** What it sounds like, when its effects do not say it. */
	sound?: Sound;

	/** Inside a bottom sheet, which is already the white page the card would draw. */
	plain?: boolean;

	/** On a page of its own: no card, whose journal it is steps back, and the story comes before what it changed. */
	reading?: boolean;
	children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const heard = sound ?? soundOfStory(effects);
	useEffect(() => {
		// A sheet has already been heard coming up: only what matters is added to it.
		if (!plain || heard !== "page") {
			Sounds.play(heard);
		}
	}, [heard, plain]);
	return <View style={reading ? styles.journalReading : plain ? styles.journalPlain : styles.journal}>
		<View style={reading ? styles.journalByline : styles.identity}>
			{emblem ? <View style={reading ? undefined : styles.journalEmblem}>{emblem}</View> : null}
			<Text style={[styles.journalTitle, reading && styles.journalBylineTitle]}>{title}</Text>
		</View>
		{effects.length > 0 && !reading ? <Effects items={effects} /> : null}
		<SurfaceProvider surface={SURFACES.SHEET}>{children}</SurfaceProvider>
		{effects.length > 0 && reading ? <EffectRows items={effects} /> : null}
	</View>;
}

/** A list lifted on the same white page as a journal entry, so the rows that follow it read as one piece. */
export function Card({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.card}><View style={styles.cardClip}><SurfaceProvider surface={SURFACES.CARD}>{children}</SurfaceProvider></View></View>;
}

const TOAST_DURATION_MS = 4_000;

/** Long enough on screen to have been read: taken away from there on, a toast has been told and never comes back. */
const TOAST_READ_MS = 1_000;
const TOAST_ENTRANCE_MS = 220;
const TOAST_ENTRANCE_OFFSET = -24;
const TOAST_UNIT_SIZE = 18;
const TOAST_EMBLEM_POP = {
	from: 0.4, friction: 4, tension: 140
} as const;
const STANDING_TITLE_EMOJI_SIZE = 22;
const BANNER_EMOJI_SIZE = 22;
const BANNER_LABEL_LINES = 2;

/** The gain a toast announces, as a number and the game emoji of its unit. */
export type ToastValue = {
	amount: string; unit: string;
};

function ToastContent({
	emblem, emblemPop, title, subtitle, value
}: {
	emblem?: ReactNode; emblemPop: Animated.Value; title: string; subtitle?: string; value?: ToastValue;
}): ReactNode {
	const styles = useStyles();
	const stacked = useLargeText();
	const amount = value
		? <View style={styles.figureValue}>
			<Text style={styles.toastAmount} numberOfLines={1}>{value.amount}</Text>
			<UnitIcon unit={value.unit} size={TOAST_UNIT_SIZE} />
		</View>
		: null;
	return <>
		{emblem ? <Animated.View style={[styles.toastEmblem, { transform: [{ scale: emblemPop }] }]}>{emblem}</Animated.View> : null}
		<View style={styles.body}>
			<Text style={styles.toastTitle} numberOfLines={stacked ? 2 : 1}>{title}</Text>
			{subtitle ? <TwemojiText textStyle={styles.toastSubtitle} numberOfLines={2}>{subtitle}</TwemojiText> : null}
			{stacked ? amount : null}
		</View>
		{stacked ? null : amount}
	</>;
}

type ToastProps = {
	emblem?: ReactNode;
	title: string;
	subtitle?: string;
	value?: ToastValue;
	onDismiss: () => void;
	onPress?: () => void;

	/** Heard as it comes down; most of them only answer a press, which has been heard. */
	sound?: Sound;
};

/** A toast whose turn has come: it slides down, and its countdown starts. */
function ShownToast({
	emblem, title, subtitle, value, onDismiss, onPress, sound
}: ToastProps): ReactNode {
	const styles = useStyles();
	const insets = useSafeAreaInsets();
	const [entrance] = useState(() => new Animated.Value(0));

	// The emblem lands once the toast is down, with a bounce: a level gained, a mission done.
	const [emblemPop] = useState(() => new Animated.Value(TOAST_EMBLEM_POP.from));
	const leave = useEffectEvent(onDismiss);
	useEffect(() => {
		if (sound) {
			Sounds.play(sound);
		}
	}, [sound]);
	useEffect(() => {
		Animated.sequence([
			Animated.timing(entrance, {
				toValue: 1, duration: TOAST_ENTRANCE_MS, useNativeDriver: true
			}),
			Animated.spring(emblemPop, {
				toValue: 1, friction: TOAST_EMBLEM_POP.friction, tension: TOAST_EMBLEM_POP.tension, useNativeDriver: true
			})
		]).start();
	}, [entrance, emblemPop]);

	// Whatever covers it, a tap or its time, it is dismissed once: a second time would dismiss what waits behind it.
	const read = useRef(false);
	const dismissed = useRef(false);
	useEffect(() => {
		const readTimer = setTimeout(() => {
			read.current = true;
		}, TOAST_READ_MS);
		const timer = setTimeout(() => {
			dismissed.current = true;
			leave();
		}, TOAST_DURATION_MS);
		return (): void => {
			clearTimeout(readTimer);
			clearTimeout(timer);
			if (read.current && !dismissed.current) {
				dismissed.current = true;
				leave();
			}
		};
	}, []);
	return <View pointerEvents="box-none" style={[styles.toastLayer, { paddingTop: insets.top + Theme.spacing.sm }]}>
		<Animated.View style={[
			styles.toastPlace, {
				opacity: entrance,
				transform: [
					{ translateY: entrance.interpolate({
						inputRange: [0, 1], outputRange: [TOAST_ENTRANCE_OFFSET, 0]
					}) }
				]
			}
		]}>
			<Pressable
				accessibilityRole="alert"
				accessibilityLiveRegion="polite"
				onPress={(): void => {
					dismissed.current = true;
					(onPress ?? onDismiss)();
				}}
				style={styles.toast}
			>
				<ToastContent emblem={emblem} emblemPop={emblemPop} title={title} {...subtitle ? { subtitle } : {}} {...value ? { value } : {}} />
			</Pressable>
		</Animated.View>
	</View>;
}

/**
 * A short acknowledgement floating over the screen, which leaves by itself; a tap sends it away sooner,
 * or where `onPress` leads. Asked for while another one is shown, it waits for its turn. Taken off the screen
 * once read, by a window or a story, it is dismissed too: a message already told does not come back.
 */
export function Toast({
	onDismiss, onPress, ...content
}: ToastProps): ReactNode {
	useDeclarePassingMessage();
	const {
		turn, shown, next
	} = useToastQueue();
	if (!shown) {
		return null;
	}
	const endingTurn = (act: () => void) => (): void => {
		next();
		act();
	};
	return <ShownToast key={turn} {...content} onDismiss={endingTurn(onDismiss)} {...onPress ? { onPress: endingTurn(onPress) } : {}} />;
}

/** React Native paints a full-screen modal white until its content lays out: the palette avoids a flash in dark mode. */
export function SheetModal(props: Omit<ModalProps, "animationType" | "backdropColor">): ReactNode {
	const colors = useColors();
	return <NativeWindow animationType="slide" backdropColor={colors.paper} {...props} />;
}

/** A full-screen modal is its own window on iOS, where `SafeAreaView` measures nothing: apply the insets here. */
export function ModalSurface({
	children, tone = "paper"
}: {
	children: ReactNode; tone?: "paper" | "wash";
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const insets = useSafeAreaInsets();
	return <View style={[
		styles.surface, {
			backgroundColor: colors[tone], paddingTop: insets.top, paddingBottom: insets.bottom
		}
	]}><SurfaceProvider surface={tone === "paper" ? SURFACES.SHEET : SURFACES.PAGE}>{children}</SurfaceProvider></View>;
}

export function LockHint({
	lock, tone = HINT_TONES.HINT, inRow = false, testID
}: {
	lock: Lock;
	tone?: HintTone;

	/** As the caption of a row, right under its title, where the row already sets the spacing. */
	inRow?: boolean;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const Icon = lock.icon ?? CircleAlert;
	const refusal = tone === HINT_TONES.REFUSAL;
	return <View style={[styles.lock, inRow && styles.lockInRow]} testID={testID}>
		<Icon size={15} color={refusal ? colors.red : colors.muted} />
		<StoryText style={[styles.lockText, refusal && styles.lockRefusal]}>{lock.reason}</StoryText>
	</View>;
}

/** What the server answered instead of doing what was asked, shown where the player asked it. */
export function Refusal({ children }: { children: string }): ReactNode {
	return <LockHint lock={{ reason: children }} tone={HINT_TONES.REFUSAL} />;
}

export function BackButton({
	label, onClose
}: {
	label: string; onClose: () => void;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onClose} style={({ pressed }): object[] => [styles.back, pressed && styles.pressed].filter(Boolean) as object[]}>
		<View style={styles.backChevron}><ChevronDown size={18} color={colors.ink} /></View>
		{/* Always « Retour », so it is never confused with a screen's own cancel button. */}
		<Text style={styles.backLabel}>{i18n.t("app:common.back")}</Text>
	</Pressable>;
}

export function Standing({
	emblem, caption, title, subtitle, children, onPress, accessibilityLabel, testID, captionColor, emblemColor
}: {
	emblem?: ReactNode;
	caption?: string;
	title: string;
	subtitle?: string;
	children?: ReactNode;
	onPress?: () => void;
	accessibilityLabel?: string;
	testID?: string;

	/** A place with its own warmth, such as a forge, tints the caption and the emblem's backdrop. */
	captionColor?: string;
	emblemColor?: string;
}): ReactNode {
	const styles = useStyles();
	const onPage = useSurface() === SURFACES.PAGE;

	// Beside the emblem, a large title has no room left for a single word.
	const stacked = useLargeText();
	const identity = <>
		{emblem
			? <View style={[
				styles.emblem,
				!onPage && styles.emblemOnSheet,
				emblemColor ? { backgroundColor: emblemColor } : null
			]}>{emblem}</View>
			: null}
		{/* Laid out afresh when the text size changes while the page is open: turned back into a row, it kept its former width and ran off the screen. */}
		<View key={stacked ? "stacked" : "beside"} style={stacked ? styles.bodyStacked : styles.body}>
			{caption ? <Text style={[styles.caption, captionColor ? { color: captionColor } : null]}>{caption}</Text> : null}
			<TwemojiText textStyle={styles.title} emojiSize={STANDING_TITLE_EMOJI_SIZE} accessibilityRole="header" {...oneWordFit(title)}>{title}</TwemojiText>
			{subtitle ? <TwemojiText textStyle={styles.caption}>{subtitle}</TwemojiText> : null}
		</View>
	</>;
	return <View style={styles.standing} testID={testID}>
		{onPress
			? <Pressable
				accessibilityRole="button"
				{...accessibilityLabel ? { accessibilityLabel } : {}}
				onPress={onPress}
				style={({ pressed }): object[] => [
					styles.identity,
					stacked && styles.identityStacked,
					pressed && styles.pressed
				].filter(Boolean) as object[]}
			>{identity}<Text style={styles.chevron}>›</Text></Pressable>
			: <View style={[styles.identity, stacked && styles.identityStacked]}>{identity}</View>}
		{children}
	</View>;
}

/** How much a notice weighs: a danger is written in red, something to settle in the warm tint of the guide. */
export const NOTICE_TONES = {
	DANGER: "danger", WARNING: "warning"
} as const;
export type NoticeTone = typeof NOTICE_TONES[keyof typeof NOTICE_TONES];

const NOTICE_ICON_SIZE = 20;
const GAIN_ICON_SIZE = 14;

function noticeTitleColor(colors: Palette, danger: boolean, withIcon: boolean): string {
	if (danger) {
		return colors.redInk;
	}
	return withIcon ? colors.goldInk : colors.ink;
}

/** What the player must see before acting, as long as it lasts: it stands out where a note would be skipped. */
export function Notice({
	tone, title, icon: Icon, children, testID
}: {
	tone: NoticeTone;
	title: string;

	/** Beside the words; the title then takes the ink of its tone. */
	icon?: LucideIcon;
	children: string;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const danger = tone === NOTICE_TONES.DANGER;
	const words = <>
		<TwemojiText textStyle={[styles.entryLabel, { color: noticeTitleColor(colors, danger, Icon !== undefined) }]}>{title}</TwemojiText>
		<StoryText style={styles.noticeText}>{children}</StoryText>
	</>;
	return <View accessible accessibilityRole="alert" style={[
		styles.notice,
		danger && styles.noticeDanger,
		Icon && styles.noticeWithIcon
	]} {...testID ? { testID } : {}}>
		{Icon ? <Icon size={NOTICE_ICON_SIZE} color={danger ? colors.redInk : colors.goldInk} /> : null}
		{Icon ? <View style={styles.noticeWords}>{words}</View> : words}
	</View>;
}

/** Whether a full screen can be left at any time, or holds the player until what it shows is over. */
export const FULL_SCREEN_KINDS = {
	STANDARD: "standard", BLOCKING: "blocking"
} as const;
export type FullScreenKind = typeof FULL_SCREEN_KINDS[keyof typeof FULL_SCREEN_KINDS];

/**
 * The one full-screen window of the app, for what needs all the room: a long list to compare, a form,
 * a fight. A standard one is left like a pushed page; a blocking one ignores the back gesture and the
 * hardware back, so a fight cannot be walked away from.
 */
export function FullScreen({
	onClose, onShow, kind = FULL_SCREEN_KINDS.STANDARD, children
}: {
	onClose: () => void;
	onShow?: () => void;
	kind?: FullScreenKind;
	children: ReactNode;
}): ReactNode {
	const blocking = kind === FULL_SCREEN_KINDS.BLOCKING;
	return <SheetModal visible onRequestClose={blocking ? (): void => undefined : onClose} {...onShow ? { onShow } : {}}>
		{/* The surface shows around the insets: it takes the tone of the page it holds, or bands would frame it. */}
		<ModalSurface tone={blocking ? "paper" : "wash"}>
			{blocking ? children : <SwipeBack onClose={onClose} ownWindow>{children}</SwipeBack>}
		</ModalSurface>
	</SheetModal>;
}

/** A window the server opens over a screen: an answer to read, or a question only Core can settle. */
export function Sheet({
	caption, title, subtitle, emblem, closeLabel, onClose, onShow, children
}: {
	caption: string;
	title: string;
	subtitle?: string;
	emblem?: ReactNode;
	closeLabel: string;
	onClose: () => void;
	onShow?: () => void;
	children: ReactNode;
}): ReactNode {
	return <FullScreen onClose={onClose} {...onShow ? { onShow } : {}}>
		<Screen>
			<BackButton label={closeLabel} onClose={onClose} />
			<Standing caption={caption} title={title} {...subtitle ? { subtitle } : {}} {...emblem ? { emblem } : {}} />
			{children}
		</Screen>
	</FullScreen>;
}

/** A short question or result in a bottom sheet, headed like a page so the player knows what it is about. */
export function QuestionSheet({
	caption, title, subtitle, emblem, onClose, onShown, children, testID
}: {
	caption?: string;
	title: string;
	subtitle?: string;
	emblem?: ReactNode;
	onClose: () => void;
	onShown?: () => void;
	children: ReactNode;
	testID?: string;
}): ReactNode {
	return <BottomSheet
		onClose={onClose}
		{...onShown ? { onShown } : {}}
		{...testID ? { testID } : {}}
		heading={<Standing {...caption ? { caption } : {}} title={title} {...subtitle ? { subtitle } : {}} {...emblem ? { emblem } : {}} />}
	>{children}</BottomSheet>;
}

/** One headline number, with the game emoji of its unit when it has one. */
export type Figure = {
	caption: string; value: string; unit?: string;
};

const FIGURE_DIGIT = /\d/u;

function FigureValue({
	figure, named = false
}: {
	figure: Figure; named?: boolean;
}): ReactNode {
	const styles = useStyles();
	return <View style={[styles.figureValue, named && styles.figureName]}>
		<TwemojiText textStyle={[styles.figureAmount, FIGURE_DIGIT.test(figure.value) && styles.figureDigits]}>{figure.value}</TwemojiText>
		{figure.unit ? <UnitIcon unit={figure.unit} size={15} /> : null}
	</View>;
}

/** Read in one breath, its caption first and its unit named: the captions of a row would otherwise all come before the values. */
function spokenFigure({
	caption, value, unit
}: Figure): AccessibilityProps & { accessible: boolean } {
	return {
		accessible: true, accessibilityLabel: caption, accessibilityValue: { text: spokenText(value, unit && unitName(unit)) }
	};
}

/** Side by side when there are several; a lone figure spans the line instead of sitting in a corner. */
export function Figures({
	items, named = false
}: {
	items: Figure[];

	/** The first value is a name that may take several lines: it gets the room the others leave, and the captions stay level. */
	named?: boolean;
}): ReactNode {
	const styles = useStyles();
	const inCard = useSurface() === SURFACES.CARD;
	const stacked = useLargeText();
	if (items.length === 1) {
		return <View {...spokenFigure(items[0])} style={[
			styles.figures,
			inCard && styles.figuresInCard,
			named && styles.figuresNamed,
			styles.figureSingle
		]}>
			<Text style={styles.caption}>{items[0].caption}</Text>
			<FigureValue figure={items[0]} named={named} />
		</View>;
	}
	if (stacked) {
		return <View style={[
			styles.figures,
			inCard && styles.figuresInCard,
			styles.figuresStacked
		]}>{items.map(figure => <View key={figure.caption} {...spokenFigure(figure)} style={styles.figureStacked}>
				<Text style={styles.caption}>{figure.caption}</Text>
				<FigureValue figure={figure} named />
			</View>)}</View>;
	}
	return <View style={[
		styles.figures,
		inCard && styles.figuresInCard,
		named && styles.figuresNamed
	]}>{items.map((figure, index) => {
			const last = index === items.length - 1 && index > 0;
			return <View key={figure.caption} {...spokenFigure(figure)} style={[
				named && index > 0 ? styles.figureFitted : styles.figure,
				last && styles.figureEnd
			]}>
				<Text style={[styles.caption, last && styles.figureEndCaption]}>{figure.caption}</Text>
				<FigureValue figure={figure} />
			</View>;
		})}</View>;
}

/** A locked button shakes its head when pressed anyway, instead of ignoring the finger. */
const REFUSAL_SHAKE = {
	distance: 6, stepMs: 45, swings: 3
} as const;

function useRefusalShake(): {
	offset: Animated.Value; shake: () => void;
} {
	const reducedMotion = useReducedMotion();
	const [offset] = useState(() => new Animated.Value(0));
	const swing = (toValue: number): Animated.CompositeAnimation => Animated.timing(offset, {
		toValue, duration: REFUSAL_SHAKE.stepMs, useNativeDriver: true
	});
	return {
		offset,
		shake: (): void => {
			Haptics.notification(NotificationFeedbackType.Warning);
			Sounds.play("locked");
			if (reducedMotion) {
				return;
			}
			const swings = Array.from({ length: REFUSAL_SHAKE.swings }, () => [swing(REFUSAL_SHAKE.distance), swing(-REFUSAL_SHAKE.distance)]).flat();
			Animated.sequence([...swings, swing(0)]).start();
		}
	};
}

type BannerAvailability = {
	blocked: boolean; refusable: boolean;
};

function bannerAvailability(pending: boolean, disabled: boolean, lock: Lock | undefined): BannerAvailability {
	return {
		blocked: pending || disabled || Boolean(lock),
		refusable: Boolean(lock) && !pending && !disabled
	};
}

/**
 * Assistive tech hears what the banner also does, or how much it has to collect. Its name is always given: without one, Android
 * keeps saying "busy" of a banner long after it is done.
 */
function bannerAccessibility(label: string, badge: number, detail: string | undefined): {
	accessibilityLabel: string; accessibilityHint?: string;
} {
	if (detail) {
		return {
			accessibilityLabel: label, accessibilityHint: detail
		};
	}
	return badge > 0
		? {
			accessibilityLabel: label, accessibilityHint: i18n.t("app:common.toCollect", { count: badge })
		}
		: { accessibilityLabel: label };
}

function BannerGlyph({
	glyph, pending, iconScale
}: {
	glyph: ReactNode; pending: boolean; iconScale: Animated.Value;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.bannerIcon}>
		{pending ? <PendingMotion>{glyph}</PendingMotion> : <Animated.View style={{ transform: [{ scale: iconScale }] }}>{glyph}</Animated.View>}
	</View>;
}

function BannerLabel({
	label, detail, quiet, danger
}: {
	label: string; detail: string | undefined; quiet: boolean; danger: boolean;
}): ReactNode {
	const styles = useStyles();

	// Large text shows all of it: the detail may name what is about to be sold.
	const lines = useLargeText() ? {} : { numberOfLines: BANNER_LABEL_LINES };
	return <View style={styles.bannerLabelBox}>
		<TwemojiText textStyle={quiet ? [styles.bannerLabel, styles.bannerQuietLabel] : styles.bannerLabel} {...lines}>{label}</TwemojiText>
		{detail
			? <TwemojiText
				textStyle={[
					styles.bannerDetail,
					danger && styles.bannerDangerDetail,
					quiet && styles.bannerQuietDetail
				]}
				{...lines}
			>{detail}</TwemojiText>
			: null}
	</View>;
}

function bannerGlyph(emoji: string | undefined, Icon: LucideIcon | undefined, color: string): ReactNode {
	if (emoji) {
		return <TwemojiIcon emoji={emoji} size={BANNER_EMOJI_SIZE} />;
	}
	return Icon ? <Icon size={20} color={color} /> : null;
}

export function ActionBanner({
	icon: Icon, emoji, label, detail, onPress, pending = false, disabled = false, lock, hint, badge = 0, quiet = false, danger = false, testID
}: {
	icon?: LucideIcon;

	/** A game emoji drawn instead of `icon`, when the action spends or earns something the game draws. */
	emoji?: string;
	label: string;

	/** What pressing also does, written inside the banner so it cannot be read as belonging to the next one. */
	detail?: string;
	onPress: () => void;
	pending?: boolean;

	/** Greyed without a notice, for when the screen already says why. */
	disabled?: boolean;
	lock?: Lock;

	/** What the player should know before pressing, without preventing the press. */
	hint?: Lock;
	badge?: number;

	/** Drawn light, beside the one thing the screen expects: two dark banners would both claim to be it. */
	quiet?: boolean;

	/** Drawn red, for what cannot be undone. */
	danger?: boolean;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const glyphColor = quiet ? colors.ink : colors.paper;
	const {
		blocked, refusable
	} = bannerAvailability(pending, disabled, lock);
	const {
		scale, iconScale, handlers
	} = usePressMotion(onPress);
	const {
		offset, shake
	} = useRefusalShake();
	const glyph = bannerGlyph(emoji, Icon, glyphColor);
	const notice = lock ?? hint;
	return <View>
		{/* A locked banner stays disabled for assistive tech; the press it ignores reaches this wrapper, which shakes it. */}
		<Pressable accessible={false} {...refusable ? { onPress: shake } : {}}>
			<Pressable
				accessibilityRole="button"
				{...bannerAccessibility(label, badge, detail)}
				accessibilityState={{
					disabled: blocked, busy: pending
				}}
				disabled={blocked}
				{...handlers}
			>
				{({ pressed }): ReactNode => <Animated.View style={[
					styles.banner,
					danger && styles.bannerDanger,
					quiet && styles.bannerQuiet,
					blocked && styles.disabled,
					pressed && styles.pressed,
					{ transform: [{ scale }, { translateX: offset }] }
				]}>
					{glyph || pending ? <BannerGlyph glyph={glyph} pending={pending} iconScale={iconScale} /> : null}
					<BannerLabel label={label} detail={detail} quiet={quiet} danger={danger} />
					<CountBadge count={badge} />
					<ArrowRight size={18} color={glyphColor} />
				</Animated.View>}
			</Pressable>
		</Pressable>
		{notice ? <LockHint lock={notice} testID={testID} /> : null}
	</View>;
}

export function ExpandableList({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.list}><SurfaceProvider surface={SURFACES.CARD}>{children}</SurfaceProvider></View>;
}

/** The actions a page offers under a list, set apart from it and from each other. */
export function ActionStack({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.actionStack}>{children}</View>;
}

/** Whether pressing an entry unfolds it, takes the player elsewhere, or does nothing at all. */
export const ENTRY_CHEVRONS = {
	EXPAND: "expand",
	FORWARD: "forward",
	NONE: "none"
} as const;
export type EntryChevron = typeof ENTRY_CHEVRONS[keyof typeof ENTRY_CHEVRONS];

function EntryChevronIcon({ chevron }: { chevron: EntryChevron }): ReactNode {
	const colors = useColors();
	if (chevron === ENTRY_CHEVRONS.NONE) {
		return null;
	}
	return <ChevronRight size={16} color={chevron === ENTRY_CHEVRONS.FORWARD ? colors.faint : colors.muted} />;
}

type EntryHeadingProps = {
	emblem?: ReactNode;
	label: string;
	caption?: ReactNode;
	danger?: boolean;
	dimmed?: boolean;

	/** Under the words: what stands at the end of the line in the usual text sizes. */
	below?: ReactNode;
};

/** The emblem, name and caption a line shows, repeated on top of its details so the player knows what they are reading. */
export function EntryHeading({
	emblem, label, caption, danger = false, dimmed = false, below
}: EntryHeadingProps): ReactNode {
	const styles = useStyles();
	return <>
		{emblem ? <View style={[styles.entryEmblem, dimmed && styles.dimmedEmblem]}>{emblem}</View> : null}
		<View style={styles.body}>
			<TwemojiText textStyle={[
				styles.entryLabel,
				danger && styles.dangerLabel,
				dimmed && styles.dimmedLabel
			]}>{label}</TwemojiText>
			{typeof caption === "string" ? <TwemojiText textStyle={styles.caption}>{caption}</TwemojiText> : caption}
			{below ? <View style={styles.entryBelow}>{below}</View> : null}
		</View>
	</>;
}

/** The details of a line rise over the screen rather than push the rest of the list down. */
function DetailSheet({
	heading, footer, onClose, children, testID, dismissal
}: {
	heading: ReactNode; footer: ReactNode; onClose: () => void; children: ReactNode; testID: string | undefined; dismissal: SheetDismissal;
}): ReactNode {
	const styles = useStyles();
	return <BottomSheet
		onClose={onClose}
		visible={dismissal.visible}
		{...dismissal.onDismissed ? { onDismissed: dismissal.onDismissed } : {}}
		heading={<View style={styles.detailHead}>{heading}</View>}
		footer={footer}
		{...testID ? { testID } : {}}
	>{children}</BottomSheet>;
}

type SheetDismissal = {
	mounted: boolean; visible: boolean; onDismissed?: () => void;
};

/**
 * iOS shows one modal at a time: a window opened while a sheet is still leaving gets lost and leaves an
 * invisible layer swallowing every touch. Given `onDismissed`, the sheet stays mounted until iOS has put it away.
 */
export function useSheetDismissal(expanded: boolean, onDismissed?: () => void): SheetDismissal {
	const [closing, setClosing] = useState(false);
	const [wasExpanded, setWasExpanded] = useState(expanded);

	// Elsewhere the modal reports no dismissal: closings are counted and answered once committed.
	const [closings, setClosings] = useState(0);
	const dismissed = useRef(onDismissed);
	useEffect(() => {
		dismissed.current = onDismissed;
	}, [onDismissed]);
	if (expanded !== wasExpanded) {
		setWasExpanded(expanded);
		if (!expanded && onDismissed) {
			if (Platform.OS === "ios") {
				setClosing(true);
			}
			else { setClosings(count => count + 1); }
		}
	}
	useEffect(() => {
		if (closings > 0) {
			dismissed.current?.();
		}
	}, [closings]);
	return {
		mounted: expanded || closing,
		visible: expanded,
		...onDismissed
			? { onDismissed: (): void => {
				setClosing(false);
				onDismissed();
			} }
			: {}
	};
}

type EntryLook = {
	expanded: boolean; highlighted: boolean; compact: boolean;
};

function entryHeaderStyle(styles: SectionStyles, {
	expanded, highlighted, compact
}: EntryLook, pressed: boolean): object[] {
	return [
		styles.entryHeader,
		compact && styles.compact,
		expanded && styles.expanded,
		highlighted && styles.highlighted,
		pressed && styles.pressed
	].filter(Boolean) as object[];
}

/** What a line is to a screen reader: a button by default, a switch with its state, or a plain statement nothing answers. */
type EntryRole = {
	kind: "button"; disabled?: boolean;
} | {
	kind: "switch"; on: boolean | undefined; disabled: boolean;
} | { kind: "statement" };

function entryAccessibility(role: EntryRole, expanded: boolean | undefined, spoken: string): AccessibilityProps {
	if (role.kind === "switch") {
		return {
			accessibilityRole: "switch",
			accessibilityState: {
				...role.on === undefined ? { busy: true } : { checked: role.on }, disabled: role.disabled
			},
			...spoken ? { accessibilityHint: spoken } : {}
		};
	}
	return {
		...role.kind === "button"
			? {
				accessibilityRole: "button",
				accessibilityState: {
					...expanded === undefined
						? {}
						: {
							selected: expanded, expanded
						},
					...role.disabled ? { disabled: true } : {}
				}
			}
			: {},
		...spoken ? { accessibilityValue: { text: spoken } } : {}
	};
}

export function ExpandableEntry({
	emblem, label, caption, danger = false, end, endSpoken, expanded, onToggle, onDismissed, chevron = ENTRY_CHEVRONS.EXPAND, highlighted = false, dimmed = false, role = { kind: "button" }, footer, children, testID
}: Omit<EntryHeadingProps, "below"> & {
	end?: ReactNode;

	/** What `end` says to a screen reader, when a component of its own draws it: its words cannot be read from here. */
	endSpoken?: string;
	expanded: boolean;
	onToggle: () => void;

	/** Once the details are fully put away, for an action that opens another window. */
	onDismissed?: () => void;
	chevron?: EntryChevron;
	highlighted?: boolean;
	dimmed?: boolean;
	role?: EntryRole;

	/** The button of the details, kept in sight however long they are. */
	footer?: ReactNode;
	children?: ReactNode;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const dismissal = useSheetDismissal(expanded, onDismissed);

	// In large text a tag at the end of the line would leave the name a few letters per line. A switch keeps its place.
	const endBelow = useLargeText() && role.kind !== "switch";
	const heading = (faded: boolean, below?: ReactNode): ReactNode => <EntryHeading emblem={emblem} label={label} caption={caption} danger={danger} dimmed={faded} below={below} />;
	return <View>
		<Pressable
			accessibilityLabel={label}
			{...entryAccessibility(role, chevron === ENTRY_CHEVRONS.EXPAND ? expanded : undefined, spokenText(caption, role.kind === "switch" ? null : endSpoken ?? end))}
			{...role.kind === "statement"
				? {}
				: { onPress: (): void => {
					// A row which leads somewhere is heard like a tab; the others are heard by what they open or set.
					if (chevron === ENTRY_CHEVRONS.FORWARD) {
						Sounds.play("tab");
					}
					onToggle();
				} }}
			style={({ pressed }): object[] => entryHeaderStyle(styles, {
				expanded, highlighted, compact: !emblem && !caption
			}, pressed && role.kind !== "statement")}
		>
			{heading(dimmed && !expanded, endBelow ? end : undefined)}
			{endBelow ? null : end}
			<EntryChevronIcon chevron={chevron} />
		</Pressable>
		{dismissal.mounted && (children || footer) ? <DetailSheet heading={heading(false)} footer={footer} onClose={onToggle} testID={testID} dismissal={dismissal}>{children}</DetailSheet> : null}
	</View>;
}

/** A plain statement of fact: what it is on the left, what it is worth on the right. */
export function Fact({
	label, value, unit, end, struck = false
}: {
	label: string;
	value?: string;
	unit?: string;
	end?: ReactNode;

	/** Struck out, as Discord does, when the value does not count this time (a pet away on an expedition misses the fight). */
	struck?: boolean;
}): ReactNode {
	const styles = useStyles();
	const stacked = useLargeText();
	const plain = end === undefined || typeof end === "string";
	return <View style={[styles.fact, stacked && styles.factStacked]} {...plain
		? {
			accessible: true, accessibilityLabel: label, accessibilityValue: { text: spokenText(end ?? value, unit && unitName(unit)) }
		}
		: {}}>
		<TwemojiText containerStyle={stacked ? styles.factLabelStacked : styles.factLabelBox} textStyle={styles.factLabel}>{label}</TwemojiText>
		{end !== undefined && typeof end !== "string"
			? end
			: <View style={styles.factValue}>
				<TwemojiText textStyle={[styles.factAmount, struck && styles.factStruck]}>{typeof end === "string" ? end : value ?? ""}</TwemojiText>
				{unit ? <UnitIcon unit={unit} size={15} /> : null}
			</View>}
	</View>;
}

function rowTrailing(styles: SectionStyles, end: ReactNode): ReactNode {
	return typeof end === "string"
		? <TwemojiText textStyle={styles.caption}>{end}</TwemojiText>
		: end;
}

/** Something a row pays: drawn small under its caption, and told with its unit to a screen reader. */
export type RowGain = {
	emoji: string; text: string; spoken: string;
};

/** The caption of a row and what it pays, written as plain elements so that the row can read them out. */
function captionWithGains(styles: SectionStyles, caption: string | undefined, gains: RowGain[]): ReactNode {
	return <>
		{caption ? <TwemojiText textStyle={styles.caption}>{caption}</TwemojiText> : null}
		<View style={styles.gains}>{gains.map(gain => <View key={gain.spoken} style={styles.gain} accessibilityLabel={gain.spoken}>
			<TwemojiIcon emoji={gain.emoji} size={GAIN_ICON_SIZE} />
			<Text style={styles.gainText}>{gain.text}</Text>
		</View>)}</View>
	</>;
}

/** A row that leads somewhere rather than unfolding, written in the same hand as the entries; `danger` writes it in red, for what cannot be undone. */
export function EntryRow({
	title, subtitle, gains = [], end, endSpoken, emblem, onPress, disabled = false, danger = false, testID
}: {
	title: string;
	subtitle?: string;
	gains?: RowGain[];
	end?: ReactNode;
	endSpoken?: string;
	emblem?: ReactNode;
	onPress?: () => void;
	disabled?: boolean;
	danger?: boolean;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const trailing = rowTrailing(styles, end);
	const caption = gains.length > 0 ? captionWithGains(styles, subtitle, gains) : subtitle;
	const action = disabled ? undefined : onPress;
	return <ExpandableEntry
		{...emblem ? { emblem } : {}}
		label={title}
		{...caption === undefined ? {} : { caption }}
		{...trailing === undefined ? {} : { end: trailing }}
		{...endSpoken === undefined ? {} : { endSpoken }}
		{...testID === undefined ? {} : { testID }}
		dimmed={disabled}
		danger={danger}
		role={onPress
			? {
				kind: "button", disabled
			}
			: { kind: "statement" }}
		expanded={false}
		onToggle={(): void => action?.()}
		chevron={action ? ENTRY_CHEVRONS.FORWARD : ENTRY_CHEVRONS.NONE}
	/>;
}

/**
 * A setting chosen among a few options, as a row of a list: its name above, the options below, so a
 * segmented control never stands alone without saying what it sets.
 */
export function ChoiceRow({
	label, caption, children
}: {
	label: string; caption?: string; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.choice}>
		<View>
			<Text style={styles.entryLabel}>{label}</Text>
			{caption ? <Text style={styles.caption}>{caption}</Text> : null}
		</View>
		{children}
	</View>;
}

/** One of the answers to a single choice, too many for a segmented control: the one in force is ticked. */
export function OptionRow({
	label, emblem, selected, pending = false, onPress, testID
}: {
	label: string; emblem?: ReactNode; selected: boolean; pending?: boolean; onPress: () => void; testID?: string;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <Pressable
		{...choiceRole(selected, { busy: pending })}
		accessibilityLabel={label}
		{...testID === undefined ? {} : { testID }}
		onPress={(): void => {
			Sounds.play("notch");
			onPress();
		}}
		style={({ pressed }): object[] => entryHeaderStyle(styles, {
			expanded: false, highlighted: false, compact: true
		}, pressed)}
	>
		<EntryHeading emblem={emblem} label={label} />
		{pending ? <ActivityIndicator size="small" color={colors.muted} /> : null}
		{selected && !pending ? <Check size={18} color={colors.ink} /> : null}
	</Pressable>;
}

/** Android draws the knob in its own teal when it is not given a colour; iOS already draws it white, with its shadow. */
const ANDROID_SWITCH = Platform.OS === "android" ? { thumbColor: BRAND_COLORS.white } : {};

/**
 * A setting turned on or off, written like the rows around it: the whole line toggles it, not only the switch, and is the
 * only one of the two a screen reader meets.
 * An unknown value, still on its way from the server, shows a spinner rather than a guess.
 */
export function SwitchRow({
	label, caption, emblem, value, onChange, disabled = false, testID
}: {
	label: string;
	caption?: string;
	emblem?: ReactNode;
	value: boolean | undefined;
	onChange: (value: boolean) => void;
	disabled?: boolean;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const known = value !== undefined;
	const set = (next: boolean): void => {
		Sounds.play("notch");
		onChange(next);
	};
	const toggle = (): void => {
		if (known && !disabled) {
			set(!value);
		}
	};
	return <ExpandableEntry
		{...emblem ? { emblem } : {}}
		label={label}
		{...caption === undefined ? {} : { caption }}
		{...testID === undefined ? {} : { testID }}
		end={known
			? <Switch
				style={styles.switch}
				accessibilityElementsHidden
				importantForAccessibility="no-hide-descendants"
				value={value}
				disabled={disabled}
				onValueChange={set}
				trackColor={{
					false: colors.line, true: colors.green
				}}
				{...ANDROID_SWITCH}
			/>
			: <ActivityIndicator size="small" color={colors.muted} />}
		role={{
			kind: "switch", on: value, disabled
		}}
		dimmed={disabled}
		expanded={false}
		onToggle={toggle}
		chevron={ENTRY_CHEVRONS.NONE}
	/>;
}

/** The bar alone, for a value already told beside it. */
export function GaugeBar({
	ratio, color
}: {
	ratio: number; color: string;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.gaugeTrack}>
		<View style={[
			styles.gaugeFill, {
				width: `${Math.min(100, Math.max(0, ratio * 100))}%`, backgroundColor: color
			}
		]} />
	</View>;
}

/** A bounded value, told as a sentence and drawn as a bar. */
export function Gauge({
	label, value, ratio, color
}: {
	label: string;
	value: string;
	ratio: number;
	color: string;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.gauge} accessible accessibilityLabel={label} accessibilityValue={{ text: value }}>
		<View style={styles.gaugeTop}>
			<TwemojiText containerStyle={styles.factLabelBox} textStyle={styles.factLabel}>{label}</TwemojiText>
			<TwemojiText textStyle={styles.gaugeValue}>{value}</TwemojiText>
		</View>
		<GaugeBar ratio={ratio} color={color} />
	</View>;
}

/** What a screen needs to write a line in the same hand as these blocks, taken from their own sheet. */
export function useSectionStyles(): {
	caption: TextStyle; value: ViewStyle; amount: TextStyle; you: TextStyle; gauge: ViewStyle;
} {
	const styles = useStyles();
	return useMemo(() => ({
		caption: styles.caption,
		value: styles.figureValue,
		amount: styles.figureAmount,
		you: styles.you,
		gauge: styles.lineGauge
	}), [styles]);
}
