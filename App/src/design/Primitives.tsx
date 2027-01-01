import {
	ReactNode, useEffect, useState
} from "react";
import { ImpactFeedbackStyle } from "expo-haptics";
import { Haptics } from "@/src/design/Haptics";
import { Sounds } from "@/src/audio/Sounds";
import {
	Animated, Easing, Platform, Pressable, type PressableProps, ScrollView, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle
} from "react-native";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { LucideIcon } from "@/src/design/FightIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { TwemojiText } from "@/src/design/TwemojiText";
import { StoryText } from "@/src/design/Story";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import {
	KeyboardRevealProvider, useKeyboardAvoidance
} from "@/src/design/KeyboardAvoidance";
import {
	createStyles, styleGroup, useColors
} from "@/src/design/ThemeContext";
import { i18n } from "@/src/translations/i18n";
import {
	SURFACES, SurfaceProvider, useSurface
} from "@/src/design/Surface";
import { useTabBarSpace } from "@/src/design/TabBarSpace";
import { CONTENT_WIDTH } from "@/src/design/Layout";
import { ScrollPlace } from "@/src/store/useKeptScroll";

/** The scroll offset only feeds the keyboard reveal, which needs no finer grain than a frame. */
const SCROLL_EVENT_THROTTLE_MS = 16;

const screenStylesOf = styleGroup(colors => StyleSheet.create({
	screenContent: {
		flexGrow: 1,
		width: "100%",
		maxWidth: CONTENT_WIDTH,
		alignSelf: "center",
		paddingTop: Theme.spacing.screenTop,
		paddingHorizontal: Theme.spacing.xl,
		paddingBottom: Theme.spacing.screenBottom,
		backgroundColor: colors.wash
	},
	hero: { marginBottom: Theme.spacing.xl },
	eyebrow: {
		color: colors.muted,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.eyebrow,
		lineHeight: Theme.lineHeight.eyebrow,
		textTransform: "uppercase",
		letterSpacing: Theme.letterSpacing.eyebrow,
		marginBottom: Theme.spacing.headerGap
	},
	heroTitle: {
		marginBottom: Theme.spacing.titleGap
	},
	heroTitleText: {
		color: colors.ink,
		fontFamily: Theme.fonts.extraBold,
		fontSize: Theme.fontSize.hero,
		letterSpacing: Theme.letterSpacing.hero,
		lineHeight: Theme.lineHeight.hero
	},
	heroSubtitle: {
		color: colors.muted,
		fontFamily: Theme.fonts.regular,
		fontSize: Theme.fontSize.body,
		lineHeight: Theme.lineHeight.heroSubtitle
	}
}));

const sectionStylesOf = styleGroup(colors => StyleSheet.create({
	footer: {
		flexGrow: 1, justifyContent: "flex-end"
	},
	screen: { backgroundColor: colors.wash },
	readingPage: { backgroundColor: colors.paper },
	sectionHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: Theme.spacing.md,
		marginBottom: Theme.spacing.sectionActionGap,
		marginTop: Theme.spacing.sectionGap
	},
	sectionHeadFirst: { marginTop: 0 },
	sectionTitle: {
		flexDirection: "row",
		alignItems: "center",
		gap: Theme.spacing.sm,
		flexShrink: 1
	},
	sectionHeader: {
		color: colors.ink,
		fontFamily: Theme.fonts.bold,
		fontSize: Theme.fontSize.sectionHeader,
		letterSpacing: Theme.letterSpacing.sectionHeader,
		flexShrink: 1
	},
	sectionHintOut: {
		color: colors.goldInk, fontSize: Theme.fontSize.note
	},
	sectionHint: {
		color: colors.muted,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.caption,
		flexShrink: 1,
		textAlign: "right"
	},

	/** Tapped on more than its words, without pushing the lines around it away. */
	sectionAction: {
		minHeight: Theme.dimensions.touchTarget,
		minWidth: Theme.dimensions.touchTarget,
		marginVertical: -Theme.spacing.md,
		alignItems: "flex-end",
		justifyContent: "center",
		paddingLeft: Theme.spacing.sm
	},
	sectionActionText: {
		color: colors.blue,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.bodySmall
	},
	rowDisabled: { opacity: 0.5 },
	empty: {
		paddingVertical: Theme.spacing.xl,
		paddingHorizontal: Theme.spacing.lg,
		alignItems: "center"
	},
	emptyText: {
		color: colors.muted,
		fontFamily: Theme.fonts.regular,
		fontSize: Theme.fontSize.note,
		lineHeight: Theme.lineHeight.note,
		textAlign: "center"
	}
}));

const fieldStylesOf = styleGroup(colors => StyleSheet.create({
	keyValue: {
		flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Theme.spacing.md, paddingVertical: 10, paddingHorizontal: Theme.spacing.lg
	},
	keyValueLabel: {
		color: colors.muted, fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.body, lineHeight: Theme.lineHeight.body
	},
	keyValueLabelContainer: { flexShrink: 1 },
	keyValueValue: {
		color: colors.ink,
		fontFamily: Theme.fonts.bold,
		fontSize: Theme.fontSize.body,
		lineHeight: Theme.lineHeight.body,
		flexShrink: 1,
		textAlign: "right"
	},
	keyValueValueContainer: {
		flexShrink: 1, alignItems: "flex-end"
	},
	stat: {
		paddingVertical: Theme.spacing.md, paddingHorizontal: Theme.spacing.lg
	},
	statHead: {
		flexDirection: "row", justifyContent: "space-between", marginBottom: Theme.spacing.sm
	},
	track: {
		height: 5, borderRadius: 3, backgroundColor: colors.line, overflow: "hidden"
	},
	fill: {
		height: "100%", borderRadius: 3
	},
	note: {
		paddingVertical: Theme.spacing.noteVertical
	},
	noteInCard: { paddingHorizontal: Theme.spacing.lg },
	noteCentered: { textAlign: "center" },
	noteTitle: {
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.note,
		lineHeight: Theme.lineHeight.note,
		color: colors.ink
	},
	noteText: {
		fontFamily: Theme.fonts.regular,
		fontSize: Theme.fontSize.note,
		lineHeight: Theme.lineHeight.note,
		color: colors.muted
	}
}));

const buttonStylesOf = styleGroup(colors => StyleSheet.create({
	buttonRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		justifyContent: "center",
		gap: 9,
		marginTop: 14
	},
	button: {
		minHeight: 44,
		alignItems: "center",
		justifyContent: "center",
		paddingVertical: Theme.spacing.md,
		paddingHorizontal: Theme.spacing.buttonHorizontal,
		borderWidth: 1,
		borderColor: colors.line,
		borderRadius: Theme.pillRadius,
		backgroundColor: colors.paper
	},
	buttonPressed: {
		backgroundColor: colors.wash,
		transform: [{ scale: 0.985 }]
	},
	buttonPrimary: {
		borderColor: colors.ink,
		backgroundColor: colors.ink
	},
	buttonDanger: {
		borderColor: colors.line
	},
	buttonText: {
		color: colors.ink,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.button
	},
	buttonLabel: {
		flexDirection: "row",
		alignItems: "center",
		gap: Theme.spacing.sm
	},
	buttonPrimaryText: {
		color: colors.paper
	},
	buttonDangerText: { color: colors.redInk }
}));

/** The red pill counting what waits to be collected behind a tab or a tile. */
const COUNT_BADGE = {
	height: 20, padding: 5, border: 2, max: 9
} as const;

const quickActionStylesOf = styleGroup(colors => StyleSheet.create({
	quickActions: {
		flexDirection: "row",
		gap: Theme.spacing.sm,
		marginTop: Theme.spacing.lg,
		marginBottom: Theme.spacing.xs
	},
	quickActionHighlighted: {
		borderColor: colors.gold, backgroundColor: colors.goldWash
	},
	quickAction: {
		flex: 1,
		minHeight: Theme.dimensions.quickActionHeight,
		alignItems: "center",
		justifyContent: "center",
		gap: Theme.spacing.xs,
		paddingVertical: Theme.spacing.quickActionVertical,
		paddingHorizontal: Theme.spacing.xs,
		borderWidth: 1,
		borderColor: colors.line,
		borderRadius: Theme.radius,
		backgroundColor: colors.paper
	},
	quickActionPressed: {
		backgroundColor: colors.wash
	},
	quickActionSlot: { flex: 1 },
	quickActionBadge: {
		position: "absolute", top: -COUNT_BADGE.height / 3, right: -COUNT_BADGE.height / 3
	},
	countBadge: {
		minWidth: COUNT_BADGE.height,
		height: COUNT_BADGE.height,
		paddingHorizontal: COUNT_BADGE.padding,
		borderRadius: COUNT_BADGE.height / 2,
		borderWidth: COUNT_BADGE.border,
		borderColor: colors.paper,
		backgroundColor: colors.red,
		alignItems: "center",
		justifyContent: "center"
	},
	countBadgeText: {
		color: colors.selectionInk,
		fontFamily: Theme.fonts.bold,
		fontSize: Theme.fontSize.eyebrow,
		lineHeight: COUNT_BADGE.height - COUNT_BADGE.border * 2,
		fontVariant: ["tabular-nums"]
	},
	quickActionLabel: {
		color: colors.ink,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.caption,
		lineHeight: Theme.lineHeight.tabLabel,
		textAlign: "center"
	}
}));

const useStyles = createStyles(colors => ({
	...screenStylesOf(colors),
	...sectionStylesOf(colors),
	...fieldStylesOf(colors),
	...buttonStylesOf(colors),
	...quickActionStylesOf(colors)
}));

type PrimitiveStyles = ReturnType<typeof useStyles>;

type ButtonVariant = "secondary" | "primary" | "danger";

type ButtonProps = {
	children: string;
	onPress?: () => void;
	variant?: ButtonVariant;
	disabled?: boolean;
	icon?: LucideIcon;

	/** A game emoji telling the action at a glance, drawn where `icon` would be. */
	emoji?: string;

	/** What the button does, for assistive tech, when its words only make sense beside the rest of its row. */
	accessibilityLabel?: string;
};

type QuickActionProps = {
	icon: string;
	children: string;
	onPress?: () => void;
	disabled?: boolean;

	/** How many rewards wait behind the tile, drawn as a pill on its corner. */
	badge?: number;

	/** In gold, when the game sends the player to this very button. */
	highlighted?: boolean;
};

const buttonVariantStyles = {
	secondary: {
		button: undefined, text: undefined
	},
	primary: {
		button: "buttonPrimary", text: "buttonPrimaryText"
	},
	danger: {
		button: "buttonDanger", text: "buttonDangerText"
	}
} as const satisfies Record<ButtonVariant, {
	button?: keyof PrimitiveStyles; text?: keyof PrimitiveStyles;
}>;

function variantStyle(styles: PrimitiveStyles, key: keyof PrimitiveStyles | undefined): StyleProp<ViewStyle & TextStyle> {
	return key ? styles[key] : undefined;
}

/**
 * Building blocks of `App/mockups/mobile.html`: a bordered card, key/value rows, section headers,
 * a progress bar and a footnote.
 */

export function Screen({
	children, contentContainerStyle, reading = false, scroll
}: {
	children: ReactNode;

	/** Where the page starts, and who follows how far it is read. */
	scroll?: Pick<ScrollPlace, "initialOffset" | "onOffset">;

	/** A page to read, white from edge to edge, instead of the backdrop cards are laid on. */
	reading?: boolean;
	contentContainerStyle?: StyleProp<ViewStyle>;
}): ReactNode {
	const styles = useStyles();
	const {
		scrollRef, clearance, onScroll, reveal
	} = useKeyboardAvoidance();
	const tabBarSpace = useTabBarSpace();

	return <ScrollView
		ref={scrollRef}
		style={[
			styles.screen,
			reading && styles.readingPage,
			{ marginBottom: clearance }
		]}
		contentContainerStyle={[
			styles.screenContent,
			reading && styles.readingPage,
			contentContainerStyle,
			tabBarSpace > 0 && { paddingBottom: tabBarSpace + Theme.spacing.lg }
		]}
		scrollIndicatorInsets={{ bottom: tabBarSpace }}
		automaticallyAdjustKeyboardInsets
		keyboardShouldPersistTaps="handled"
		keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
		{...scroll
			? { contentOffset: {
				x: 0, y: scroll.initialOffset
			} }
			: {}}
		onScroll={(event): void => {
			onScroll(event);
			scroll?.onOffset(event.nativeEvent.contentOffset.y);
		}}
		scrollEventThrottle={SCROLL_EVENT_THROTTLE_MS}
	>
		<KeyboardRevealProvider reveal={reveal}><SurfaceProvider surface={reading ? SURFACES.SHEET : SURFACES.PAGE}>{children}</SurfaceProvider></KeyboardRevealProvider>
	</ScrollView>;
}

/** The way on, at the bottom of the screen however short the page, so it is always under the thumb. */
export function Footer({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.footer}>{children}</View>;
}

/** Already bigger than the text under it, a header stops growing before its longest word is cut in two. */
const LARGEST_HEADER_SCALE = 2;

export function SectionHeader({
	children, action, icon, hintStandsOut = false, first = false
}: {
	children: string;

	/** The game emoji of what the section holds, when it has one. */
	icon?: string;
	action?: {
		label?: string;
		hint?: string;

		/** How a screen reader says the hint, when what is written changes too often to be read out. */
		hintLabel?: string;
		onPress?: () => void;
	};

	/** A hint the player must not miss, such as a deadline. */
	hintStandsOut?: boolean;
	first?: boolean;
}): ReactNode {
	const styles = useStyles();
	return (
		<View style={[styles.sectionHead, first && styles.sectionHeadFirst]}>
			<View style={styles.sectionTitle}>
				{icon ? <TwemojiIcon emoji={icon} size={Theme.fontSize.note} /> : null}
				<Text accessibilityRole="header" maxFontSizeMultiplier={LARGEST_HEADER_SCALE} style={styles.sectionHeader}>{children}</Text>
			</View>
			{action?.hint ? <Text accessibilityLabel={action.hintLabel} style={[styles.sectionHint, hintStandsOut && styles.sectionHintOut]}>{action.hint}</Text> : null}
			{action?.label && action.onPress
				? (
					<Pressable accessibilityRole="button" onPress={action.onPress} style={styles.sectionAction}>
						<Text style={styles.sectionActionText}>{action.label}</Text>
					</Pressable>
				)
				: null}
		</View>
	);
}

export function Note({
	children, centered = false
}: {
	children: string;

	/** Under the centered title of a window. */
	centered?: boolean;
}): ReactNode {
	const styles = useStyles();
	const inCard = useSurface() === SURFACES.CARD;
	return <TwemojiText containerStyle={[styles.note, inCard && styles.noteInCard]} textStyle={[styles.noteText, centered && styles.noteCentered]}>{children}</TwemojiText>;
}

/** A game text set aside like a note, a travel advice for one: it keeps its emphasis, and its links still open. */
export function StoryNote({
	title, children
}: {
	title?: string; children: string;
}): ReactNode {
	const styles = useStyles();
	const inCard = useSurface() === SURFACES.CARD;
	return <View style={[styles.note, inCard && styles.noteInCard]}>
		{title ? <Text style={styles.noteTitle}>{title}</Text> : null}
		<StoryText style={styles.noteText}>{children}</StoryText>
	</View>;
}

function getButtonStyle(styles: PrimitiveStyles, variant: ButtonVariant, disabled: boolean, pressed = false): StyleProp<ViewStyle> {
	return [
		styles.button,
		variantStyle(styles, buttonVariantStyles[variant].button),
		pressed && styles.buttonPressed,
		disabled && styles.rowDisabled
	];
}

export function Button({
	children, onPress, variant = "secondary", disabled = false, icon: Icon, emoji, accessibilityLabel
}: ButtonProps): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const button = (
		<View style={styles.buttonLabel}>
			{emoji ? <TwemojiIcon emoji={emoji} size={Theme.fontSize.rowTitle} /> : null}
			{Icon && !emoji ? <Icon size={16} color={variant === "primary" ? colors.paper : colors.ink} /> : null}
			<TwemojiText textStyle={[styles.buttonText, variantStyle(styles, buttonVariantStyles[variant].text)]}>{children}</TwemojiText>
		</View>
	);

	if (!onPress) {
		return <View style={getButtonStyle(styles, variant, disabled)}>{button}</View>;
	}

	return (
		<Pressable
			accessibilityRole="button"
			{...accessibilityLabel ? { accessibilityLabel } : {}}
			disabled={disabled}
			onPress={onPress}
			style={({ pressed }) => getButtonStyle(styles, variant, disabled, pressed)}
		>
			{button}
		</Pressable>
	);
}

export function ButtonRow({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.buttonRow}>{children}</View>;
}

export function QuickActions({ children }: { children: ReactNode }): ReactNode {
	const styles = useStyles();
	return <View style={styles.quickActions}>{children}</View>;
}

/** How far a quick action sinks under the finger, and how far its emoji jumps once released. */
const QUICK_ACTION_MOTION = {
	pressedScale: 0.93, iconPop: 1.35
} as const;

function spring(value: Animated.Value, toValue: number, bounciness: number): void {
	Animated.spring(value, {
		toValue, bounciness, speed: 28, useNativeDriver: true
	}).start();
}

/** A control pressed many times a session: it sinks under the finger, springs back, its emoji pops and the phone taps back. */
export function usePressMotion(onPress: () => void): {
	scale: Animated.Value; iconScale: Animated.Value; handlers: Pick<PressableProps, "onPressIn" | "onPressOut" | "onPress">;
} {
	const reducedMotion = useReducedMotion();
	const [scale] = useState(() => new Animated.Value(1));
	const [iconScale] = useState(() => new Animated.Value(1));
	return {
		scale,
		iconScale,
		handlers: {
			onPressIn: (): void => {
				if (!reducedMotion) {
					spring(scale, QUICK_ACTION_MOTION.pressedScale, 0);
				}
			},
			onPressOut: (): void => {
				if (!reducedMotion) {
					spring(scale, 1, 14);
				}
			},
			onPress: (): void => {
				Haptics.impact(ImpactFeedbackStyle.Medium);
				Sounds.play("press");
				if (!reducedMotion) {
					iconScale.setValue(QUICK_ACTION_MOTION.iconPop);
					spring(iconScale, 1, 18);
				}
				onPress();
			}
		}
	};
}

/** While the server answers, the control's own icon flips and hops like a tossed coin. */
const PENDING_MOTION = {
	turnMs: 850, hop: -6, perspective: 400, dimmedOpacity: 0.35
} as const;

export function PendingMotion({ children }: { children: ReactNode }): ReactNode {
	const reducedMotion = useReducedMotion();
	const [turn] = useState(() => new Animated.Value(0));
	useEffect(() => {
		const loop = Animated.loop(Animated.timing(turn, {
			toValue: 1, duration: PENDING_MOTION.turnMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true
		}));
		loop.start();
		return (): void => loop.stop();
	}, [turn]);
	const style = reducedMotion
		? { opacity: turn.interpolate({
			inputRange: [
				0,
				0.5,
				1
			],
			outputRange: [
				1,
				PENDING_MOTION.dimmedOpacity,
				1
			]
		}) }
		: { transform: [
			{ perspective: PENDING_MOTION.perspective },
			{ translateY: turn.interpolate({
				inputRange: [
					0,
					0.5,
					1
				],
				outputRange: [
					0,
					PENDING_MOTION.hop,
					0
				]
			}) },
			{ rotateY: turn.interpolate({
				inputRange: [0, 1], outputRange: ["0deg", "360deg"]
			}) }
		] };
	return <Animated.View style={style} testID="pending-motion">{children}</Animated.View>;
}

/** Counts what waits to be collected, so the player follows the pills down to it; nothing when nothing waits. */
export function CountBadge({
	count, testID
}: {
	count: number; testID?: string;
}): ReactNode {
	const styles = useStyles();
	if (count <= 0) {
		return null;
	}
	return <View
		style={styles.countBadge}
		accessibilityLabel={i18n.t("app:common.toCollect", { count })}
		testID={testID ?? "count-badge"}
	>
		{/* The pill keeps its size, a larger figure would be cut by it; the count is also read aloud. Android caps the letters alone, never their line height. */}
		<Text style={styles.countBadgeText} allowFontScaling={false}>{count > COUNT_BADGE.max ? `${COUNT_BADGE.max}+` : String(count)}</Text>
	</View>;
}

/** How small a lone word may get before it is cut after all. */
const SMALLEST_WORD_SCALE = 0.65;

/** A lone word too long for its tile shrinks a little: broken in two, as German words would be, it would not read. */
export function oneWordFit(label: string): Pick<TextProps, "numberOfLines" | "adjustsFontSizeToFit" | "minimumFontScale"> {
	return label.trim().includes(" ")
		? {}
		: {
			numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: SMALLEST_WORD_SCALE
		};
}

function QuickActionContent({
	icon, label, iconScale, badge
}: {
	icon: string; label: string; iconScale?: Animated.Value; badge?: number;
}): ReactNode {
	const styles = useStyles();
	return <>
		<Animated.View style={iconScale ? { transform: [{ scale: iconScale }] } : undefined}>
			<TwemojiIcon emoji={icon} size={Theme.dimensions.quickActionIcon} />
		</Animated.View>
		<Text style={styles.quickActionLabel} maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} {...oneWordFit(label)}>{label}</Text>
		{badge ? <View style={styles.quickActionBadge}><CountBadge count={badge} /></View> : null}
	</>;
}

function PressableQuickAction({
	icon, children, onPress, disabled, badge, highlighted
}: Required<Omit<QuickActionProps, "badge">> & Pick<QuickActionProps, "badge">): ReactNode {
	const styles = useStyles();
	const {
		scale, iconScale, handlers
	} = usePressMotion(onPress);
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityState={{ disabled }}
			disabled={disabled}
			{...handlers}
			style={styles.quickActionSlot}
		>
			{({ pressed }): ReactNode => <Animated.View style={[
				styles.quickAction,
				highlighted && styles.quickActionHighlighted,
				pressed && styles.quickActionPressed,
				disabled && styles.rowDisabled,
				{ transform: [{ scale }] }
			]}>
				<QuickActionContent icon={icon} label={children} iconScale={iconScale} {...badge ? { badge } : {}} />
			</Animated.View>}
		</Pressable>
	);
}

export function QuickAction({
	icon, children, onPress, disabled = false, badge, highlighted = false
}: QuickActionProps): ReactNode {
	const styles = useStyles();
	if (!onPress) {
		return <View style={[styles.quickAction, disabled && styles.rowDisabled]}>
			<QuickActionContent icon={icon} label={children} {...badge ? { badge } : {}} />
		</View>;
	}
	return <PressableQuickAction icon={icon} onPress={onPress} disabled={disabled} highlighted={highlighted} {...badge ? { badge } : {}}>{children}</PressableQuickAction>;
}

export function EmptyState({ children }: { children: string }): ReactNode {
	const styles = useStyles();
	return (
		<View style={styles.empty}>
			<StoryText style={styles.emptyText}>{children}</StoryText>
		</View>
	);
}
