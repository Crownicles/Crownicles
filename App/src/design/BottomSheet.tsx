import {
	createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState
} from "react";
import {
	Animated, GestureResponderEvent, KeyboardAvoidingView, PanResponder, PanResponderGestureState, PanResponderInstance, Platform,
	Pressable, ScrollView, ScrollViewInstance, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Sounds } from "@/src/audio/Sounds";
import { NativeWindow } from "@/src/design/NativeWindow";
import { useSuspendSwipeBack } from "@/src/design/SwipeBack";
import {
	SHEET_WIDTH, useLayout
} from "@/src/design/Layout";
import { Theme } from "@/src/design/Theme";
import {
	SURFACES, SurfaceProvider
} from "@/src/design/Surface";
import { createStyles } from "@/src/design/ThemeContext";
import { useLargeText } from "@/src/design/useLargeText";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import { i18n } from "@/src/translations/i18n";

const GRABBER_HEIGHT = 4;

const useStyles = createStyles(colors => ({
	backdrop: {
		flex: 1, justifyContent: "flex-end"
	},
	veil: {
		...StyleSheet.absoluteFill, backgroundColor: colors.overlay
	},
	card: {
		backgroundColor: colors.paper, borderTopLeftRadius: Theme.radius * 2, borderTopRightRadius: Theme.radius * 2, paddingHorizontal: Theme.spacing.xl, paddingTop: Theme.spacing.md, gap: Theme.spacing.lg, maxHeight: "85%", width: "100%", maxWidth: SHEET_WIDTH, alignSelf: "center"
	},

	// Away from the edges of a wide screen, the sheet is a card of its own.
	cardAfloat: {
		borderRadius: Theme.radius * 2, marginBottom: Theme.spacing.xxl
	},
	grabber: {
		alignSelf: "center", width: 40, height: GRABBER_HEIGHT, borderRadius: GRABBER_HEIGHT / 2, backgroundColor: colors.line
	},
	body: {
		gap: Theme.spacing.md, paddingHorizontal: Theme.spacing.xl
	},
	handle: {
		gap: Theme.spacing.lg, minHeight: Theme.dimensions.compactRowMinHeight
	},

	// Without a heading the grip keeps its height, but the content rises over it to follow the grabber closely.
	handleBare: { marginBottom: GRABBER_HEIGHT - Theme.dimensions.compactRowMinHeight },

	// Spans the card's margins so the scroll indicator runs in them, not over right-aligned values.
	scroll: {
		flexGrow: 0, flexShrink: 1, marginHorizontal: -Theme.spacing.xl
	}
}));

/**
 * Settles quickly with a hint of bounce, like a sheet dropped on a table. Until the spring ends, React Native
 * measures the buttons where the sheet started, off screen, and drops any press whose finger moves: the end is
 * called as soon as the eye sees the sheet still, not a second later.
 */
const SHEET_SPRING = {
	damping: 22, stiffness: 220, mass: 0.9, restDisplacementThreshold: 1, restSpeedThreshold: 30, useNativeDriver: true
} as const;
const SHEET_DISMISS = {
	distance: 90, velocity: 0.8, slop: 10, verticalRatio: 2, pull: 70
} as const;
const SHEET_LEAVE = { returnAfterMs: 1_500 } as const;

/** Stiff and clamped: the sheet keeps the finger's momentum and leaves without bouncing at the bottom, soon enough to give the page back. */
const SHEET_LEAVE_SPRING = {
	stiffness: 520, damping: 42, mass: 1, overshootClamping: true, useNativeDriver: true
} as const;
const MILLISECONDS_PER_SECOND = 1_000;
const SHEET_SCROLL_THROTTLE_MS = 16;

type SheetDrag = Pick<PanResponderGestureState, "dx" | "dy" | "numberActiveTouches">;

export function sheetDragStarts(gesture: SheetDrag, scrollOffset = 0): boolean {
	return gesture.numberActiveTouches === 1 && scrollOffset <= 0 && gesture.dy > SHEET_DISMISS.slop && gesture.dy > Math.abs(gesture.dx) * SHEET_DISMISS.verticalRatio;
}

class SheetGestureState {
	private scrollOffset = 0;

	private nestedScrollOffset = 0;

	private scrollAtTouchStart = 0;

	private interrupted = false;

	public updateScroll(offset: number): void { this.scrollOffset = offset; }

	public updateNestedScroll(offset: number): void { this.nestedScrollOffset = offset; }

	public beginTouch(): void { this.scrollAtTouchStart = Math.max(this.scrollOffset, this.nestedScrollOffset); }

	public starts(gesture: SheetDrag): boolean { return sheetDragStarts(gesture, this.scrollAtTouchStart); }

	public beginDrag(): void { this.interrupted = false; }

	public acceptsMove(touches: number): boolean {
		if (touches > 1) {
			this.interrupted = true;
		}
		return !this.interrupted;
	}


	// A drag that ends up sideways is a swipe across the content, never a request to close.
	public closes(gesture: Pick<PanResponderGestureState, "dx" | "dy" | "vy">): boolean {
		return !this.interrupted && gesture.dy > Math.abs(gesture.dx) && (gesture.dy > SHEET_DISMISS.distance || gesture.vy > SHEET_DISMISS.velocity);
	}
}

/**
 * Closing slides the sheet down before its owner removes it. A sheet its owner keeps open (a question
 * that must be answered) comes back up rather than linger off screen, swallowing every touch.
 */
function useSheetLeave(offset: Animated.Value, distance: number, onClose: () => void): (velocity?: number) => void {
	const reducedMotion = useReducedMotion();
	const leaving = useRef(false);
	const close = useRef(onClose);
	const comeBack = useRef<ReturnType<typeof setTimeout> | null>(null);
	const mounted = useRef(true);
	useEffect(() => {
		close.current = onClose;
	}, [onClose]);
	useEffect(() => {
		mounted.current = true;
		return (): void => {
			mounted.current = false;
			if (comeBack.current) {
				clearTimeout(comeBack.current);
			}
		};
	}, []);
	return useCallback((velocity = 0): void => {
		if (leaving.current) {
			return;
		}
		leaving.current = true;
		const closed = (): void => {
			if (!mounted.current) {
				return;
			}
			close.current();
			comeBack.current = setTimeout(() => {
				leaving.current = false;
				Animated.spring(offset, {
					toValue: 0, ...SHEET_SPRING
				}).start();
			}, SHEET_LEAVE.returnAfterMs);
		};
		if (reducedMotion) {
			closed();
			return;
		}

		// The gesture measures pixels per millisecond, the spring pixels per second.
		Animated.spring(offset, {
			toValue: distance, velocity: velocity * MILLISECONDS_PER_SECOND, ...SHEET_LEAVE_SPRING
		}).start(closed);
	}, [
		distance,
		offset,
		reducedMotion
	]);
}

function settle(offset: Animated.Value): void {
	Animated.spring(offset, {
		toValue: 0, ...SHEET_SPRING
	}).start();
}

/** The header always answers a downward drag; the content only once it is scrolled back to its top. */
function useSheetDrag(offset: Animated.Value, gestureState: SheetGestureState, leave: (velocity?: number) => void): {
	headerDrag: PanResponderInstance; contentDrag: PanResponderInstance;
} {
	const dragHandlers = useMemo(() => ({
		onPanResponderGrant: (): void => {
			gestureState.beginDrag();
			offset.stopAnimation();
		},
		onPanResponderMove: (_event: GestureResponderEvent, gesture: PanResponderGestureState): void => {
			if (!gestureState.acceptsMove(gesture.numberActiveTouches)) {
				settle(offset);
				return;
			}
			offset.setValue(Math.max(0, gesture.dy));
		},
		onPanResponderRelease: (_event: GestureResponderEvent, gesture: PanResponderGestureState): void => {
			if (gestureState.closes(gesture)) {
				leave(gesture.vy);
				return;
			}

			// A sheet that cannot be dismissed yet settles back instead of staying where the finger left it.
			settle(offset);
		},
		onPanResponderTerminate: (): void => settle(offset)
	}), [
		gestureState,
		offset,
		leave
	]);
	const headerDrag = useMemo(() => PanResponder.create({
		// The native window claims every touch nobody inside takes at its start, and its descendants are then never asked again: the header takes it first.
		onStartShouldSetPanResponder: (): boolean => true,
		onMoveShouldSetPanResponderCapture: (_event, gesture): boolean => sheetDragStarts(gesture),
		...dragHandlers
	}), [dragHandlers]);
	const contentDrag = useMemo(() => PanResponder.create({
		onStartShouldSetPanResponderCapture: (): boolean => {
			gestureState.beginTouch();
			return false;
		},
		onMoveShouldSetPanResponderCapture: (_event, gesture): boolean => gestureState.starts(gesture),
		...dragHandlers
	}), [dragHandlers, gestureState]);
	return {
		headerDrag, contentDrag
	};
}

/** Where a scroller nested in a sheet reports how far down it is, so the sheet knows when a downward drag is a scroll. */
const SheetScrollContext = createContext<(offset: number) => void>(() => undefined);

/** The sheet's content, scrolled on its own; iOS hands it the pull, and released far enough past the top it takes the sheet away. */
function SheetContent({
	gestureState, leave, children
}: {
	gestureState: SheetGestureState; leave: () => void; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const reportNestedScroll = useCallback((offset: number): void => gestureState.updateNestedScroll(offset), [gestureState]);
	return <ScrollView
		style={styles.scroll}
		contentContainerStyle={styles.body}
		keyboardShouldPersistTaps="handled"
		onScroll={event => gestureState.updateScroll(event.nativeEvent.contentOffset.y)}
		alwaysBounceVertical
		onScrollEndDrag={event => {
			if (event.nativeEvent.contentOffset.y < -SHEET_DISMISS.pull) {
				leave();
			}
		}}
		scrollEventThrottle={SHEET_SCROLL_THROTTLE_MS}
	><SheetScrollContext.Provider value={reportNestedScroll}>{children}</SheetScrollContext.Provider></ScrollView>;
}

function SheetHandle({
	drag, heading
}: {
	drag: PanResponderInstance; heading: ReactNode;
}): ReactNode {
	const styles = useStyles();
	return <View {...drag.panHandlers} style={[styles.handle, !heading && styles.handleBare]} testID="bottom-sheet-handle">
		<View style={styles.grabber} />
		{heading}
	</View>;
}

/** The heading and the content under it, both laid on the white of the sheet. */
function SheetPage({
	drag, heading, footer, gestureState, leave, children
}: {
	drag: PanResponderInstance; heading: ReactNode; footer: ReactNode; gestureState: SheetGestureState; leave: () => void; children: ReactNode;
}): ReactNode {
	// Large text would leave nothing of the screen to the content above it.
	const pinned = !useLargeText();
	return <SurfaceProvider surface={SURFACES.SHEET}>
		<SheetHandle drag={drag} heading={heading} />
		<SheetContent gestureState={gestureState} leave={leave}>
			{children}
			{pinned ? null : footer}
		</SheetContent>
		{pinned ? footer : null}
	</SurfaceProvider>;
}

type SheetRise = {
	animationType: "none" | "fade"; rise: () => void; descend: () => void;
};

/**
 * Rises once its window is there, then calls `onShown` when it has settled: started any sooner, the first half of
 * the movement would play unseen. The window itself comes and goes at once, since the sheet and its veil already move: it
 * only fades away for an owner that removes it without sliding it down, or it would hold every touch meanwhile.
 */
function useSheetRise(offset: Animated.Value, distance: number, onShown: (() => void) | undefined): SheetRise {
	const [settled, setSettled] = useState(false);
	return {
		// Android rebuilds an open window whose animation changes: the sheet would leave and rise a second time.
		animationType: settled && Platform.OS !== "android" ? "fade" : "none",
		rise: (): void => {
			Sounds.play("unfold");
			offset.setValue(distance);
			Animated.spring(offset, {
				toValue: 0, ...SHEET_SPRING
			}).start(({ finished }) => {
				if (finished) {
					setSettled(true);
					onShown?.();
				}
			});
		},
		descend: (): void => setSettled(false)
	};
}

/**
 * Everything that rises from the bottom: the detail of a line, a quick question, a short result.
 * A tap above it or a downward drag of its header or unscrolled content puts it away.
 */
export function BottomSheet({
	onClose, onShown, onDismissed, visible = true, heading, footer, children, testID
}: {
	onClose: () => void;

	/** Once the sheet has settled, for an animation that should not play while it is still rising. */
	onShown?: () => void;

	/** Once iOS has fully put the sheet away, after `visible` turned false. */
	onDismissed?: () => void;
	visible?: boolean;
	heading?: ReactNode;

	/** Stays in sight under a content too long for the screen: what the sheet is opened to do. */
	footer?: ReactNode;
	children: ReactNode;
	testID?: string;
}): ReactNode {
	const styles = useStyles();
	const insets = useSafeAreaInsets();
	const { height } = useWindowDimensions();
	const afloat = useLayout().rail;
	const [offset] = useState(() => new Animated.Value(height));
	const [gestureState] = useState(() => new SheetGestureState());

	// Only its own height hides the sheet: from further down, part of the movement would play off screen.
	const [distance, setDistance] = useState(height);
	const slideAway = useSheetLeave(offset, distance, onClose);
	useSuspendSwipeBack(visible);
	const {
		animationType, rise, descend
	} = useSheetRise(offset, distance, onShown);
	const leave = (velocity?: number): void => {
		descend();
		slideAway(velocity);
	};
	const {
		headerDrag, contentDrag
	} = useSheetDrag(offset, gestureState, leave);

	// The veil lightens as the sheet goes down, so a drag or a close reads as one movement.
	const veilOpacity = offset.interpolate({
		inputRange: [0, distance], outputRange: [1, 0], extrapolate: "clamp"
	});
	return <NativeWindow
		visible={visible}
		transparent
		animationType={animationType}
		statusBarTranslucent
		onShow={rise}
		onRequestClose={(): void => leave()}
		{...onDismissed ? { onDismiss: onDismissed } : {}}
	>
		<KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
			<Animated.View pointerEvents="none" style={[styles.veil, { opacity: veilOpacity }]} />
			<Pressable accessibilityRole="button" accessibilityLabel={i18n.t("app:common.back")} style={StyleSheet.absoluteFill} onPress={(): void => leave()} testID="detail-sheet-backdrop" />
			<Animated.View {...contentDrag.panHandlers} style={[
				styles.card,
				afloat && styles.cardAfloat,
				{
					paddingBottom: (afloat ? 0 : insets.bottom) + Theme.spacing.xl, transform: [{ translateY: offset }]
				}
			]} onLayout={(event): void => setDistance(event.nativeEvent.layout.height)} testID={testID}>
				<SheetPage drag={headerDrag} heading={heading} gestureState={gestureState} leave={leave} footer={footer}>{children}</SheetPage>
			</Animated.View>
		</KeyboardAvoidingView>
	</NativeWindow>;
}

/**
 * A scroller of its own inside a sheet, for a long list kept to part of the screen. Dragging down its
 * scrolled content reads it back instead of taking the sheet away. Started at the end, it opens on the latest lines.
 */
export function SheetScrollView({
	style, startAtEnd = false, children, testID
}: {
	style?: StyleProp<ViewStyle>;
	startAtEnd?: boolean;
	children: ReactNode;
	testID?: string;
}): ReactNode {
	const report = useContext(SheetScrollContext);
	const scroll = useRef<ScrollViewInstance>(null);
	const size = useRef({
		viewport: 0, content: 0, positioned: false, endPending: false
	});

	// Not every platform reports the jump to the end as a scroll: the offset it lands on is reported here.
	const reportEnd = (): void => {
		const {
			viewport, content, endPending
		} = size.current;
		if (!endPending || viewport <= 0) {
			return;
		}
		size.current.endPending = false;
		report(Math.max(0, content - viewport));
	};
	return <ScrollView
		ref={scroll}
		style={style}
		scrollEventThrottle={SHEET_SCROLL_THROTTLE_MS}
		onScroll={(event): void => report(event.nativeEvent.contentOffset.y)}
		onLayout={(event): void => {
			size.current.viewport = event.nativeEvent.layout.height;
			reportEnd();
		}}
		onContentSizeChange={(_width, height): void => {
			size.current.content = height;
			if (!startAtEnd || size.current.positioned) {
				return;
			}
			size.current.positioned = true;
			size.current.endPending = true;
			scroll.current?.scrollToEnd({ animated: false });
			reportEnd();
		}}
		{...testID ? { testID } : {}}
	>{children}</ScrollView>;
}
