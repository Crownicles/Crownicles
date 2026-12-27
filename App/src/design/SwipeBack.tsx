import {
	createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState
} from "react";
import {
	Animated, BackHandler, PanResponder, StyleSheet, useWindowDimensions, type ViewStyle
} from "react-native";
import { useFocusEffect } from "expo-router";
import { Palette } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";

/** Where a finger may start the gesture, so a tap on a row is never mistaken for a way out. */
const EDGE_WIDTH = 42;
const ACTIVATION_DISTANCE = 12;
const RELEASE_RATIO = 0.32;
const RELEASE_VELOCITY = 0.5;
const CLOSE_DURATION = 170;

/** How long a page swept off the screen may take to go away, before it is shown again rather than left blank. */
const GONE_DELAY = 300;

type Gesture = {
	x0: number; dx: number; dy: number; vx: number;
};

/** A drag the view should follow: born on the edge, clearly horizontal, already under way. */
export function edgeSwipeStarts(gesture: Pick<Gesture, "x0" | "dx" | "dy">): boolean {
	return gesture.x0 < EDGE_WIDTH && gesture.dx > ACTIVATION_DISTANCE && Math.abs(gesture.dy) < gesture.dx;
}

/** A drag long enough, or thrown fast enough, to mean the player wants out. */
export function edgeSwipeCloses(gesture: Pick<Gesture, "dx" | "vx">, width: number): boolean {
	return gesture.dx > width * RELEASE_RATIO || gesture.vx > RELEASE_VELOCITY;
}

/** A hairline parts the page from the one it uncovers: a shadow would also bleed over the header above. */
function sheetStyleOf(colors: Palette): ViewStyle {
	return {
		backgroundColor: colors.wash,
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: colors.line
	};
}

const useStyles = createStyles(colors => ({
	sheet: {
		...sheetStyleOf(colors),
		flex: 1
	},
	overlay: {
		...sheetStyleOf(colors),
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0
	}
}));

/** Taken at its start, a touch may still turn out to be a tap or a scroll: the page only follows once it is a swipe. */
class EdgeDrag {
	private swiping = false;

	public get active(): boolean { return this.swiping; }

	public reset(): void {
		this.swiping = false;
	}

	public follow(gesture: Parameters<typeof edgeSwipeStarts>[0]): boolean {
		this.swiping ||= edgeSwipeStarts(gesture);
		return this.swiping;
	}
}

const SwipeBackDepth = createContext<((delta: number) => void) | null>(null);
const SwipeBackOpen = createContext(false);
const SwipeBackSuspension = createContext<(() => () => void) | null>(null);

/** How many sheets currently stand over the view; read by the gesture, which outlives every render. */
class Suspensions {
	private count = 0;

	public get active(): boolean { return this.count > 0; }

	public readonly add = (): () => void => {
		this.count += 1;
		return (): void => {
			this.count -= 1;
		};
	};
}

/**
 * A sheet is a modal, yet its touches still travel through the views it was opened from:
 * while it is open, a drag from its left edge must not take the whole view away under it.
 */
export function useSuspendSwipeBack(active: boolean): void {
	const suspend = useContext(SwipeBackSuspension);
	useEffect(() => active && suspend ? suspend() : undefined, [active, suspend]);
}

/** Tab paging and the back gesture both live on a horizontal drag, so only one of them may listen at a time. */
export function SwipeBackBoundary({ children }: { children: ReactNode }): ReactNode {
	const [depth, setDepth] = useState(0);
	const change = useCallback((delta: number) => setDepth(current => current + delta), []);
	return <SwipeBackDepth.Provider value={change}><SwipeBackOpen.Provider value={depth > 0}>{children}</SwipeBackOpen.Provider></SwipeBackDepth.Provider>;
}

/** Whether a detail view is currently stacked over the tab it belongs to. */
export function useSwipeBackOpen(): boolean {
	return useContext(SwipeBackOpen);
}

/** Dragging from the left edge closes the view, the same way a pushed route would. */
export function SwipeBack({
	onClose, overlay, still = false, children
}: {
	onClose: () => void;
	overlay?: boolean;

	/** Nothing is under the view: it stays in place under the finger. */
	still?: boolean;
	children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const { width } = useWindowDimensions();
	const [translateX] = useState(() => new Animated.Value(0));
	const [suspensions] = useState(() => new Suspensions());
	const [drag] = useState(() => new EdgeDrag());
	const reportDepth = useContext(SwipeBackDepth);

	// A sub-page left open in another tab must not hold the paging of the tab on screen.
	useFocusEffect(useCallback(() => {
		reportDepth?.(1);

		// Closed by a drag, a page some tab still holds was left off the screen: coming back to it would show nothing.
		translateX.setValue(0);
		return (): void => reportDepth?.(-1);
	}, [reportDepth, translateX]));
	useFocusEffect(useCallback(() => {
		const listener = BackHandler.addEventListener("hardwareBackPress", () => {
			onClose();
			return true;
		});
		return (): void => listener.remove();
	}, [onClose]));
	const responder = useMemo(() => {
		const settle = (): void => {
			Animated.spring(translateX, {
				toValue: 0,
				useNativeDriver: true,
				bounciness: 0
			}).start();
		};
		return PanResponder.create({
			/**
			 * A native window claims every touch nobody takes at its start, and nothing inside is asked again: a thumb laid on the
			 * blank margin would never bring the page back.
			 */
			onStartShouldSetPanResponder: ({ nativeEvent }) => !still && !suspensions.active && nativeEvent.pageX < EDGE_WIDTH,

			/** Claimed on capture, otherwise the scrolling content underneath keeps the finger for itself. */
			onMoveShouldSetPanResponderCapture: (_event, gesture) => !still && !suspensions.active && edgeSwipeStarts(gesture),
			onPanResponderGrant: () => drag.reset(),
			onPanResponderMove: (_event, gesture) => {
				if (drag.follow(gesture)) {
					translateX.setValue(Math.max(0, gesture.dx));
				}
			},
			onPanResponderRelease: (_event, gesture) => {
				if (drag.active && edgeSwipeCloses(gesture, width)) {
					Animated.timing(translateX, {
						toValue: width,
						duration: CLOSE_DURATION,
						useNativeDriver: true
					}).start(() => {
						onClose();
						setTimeout(() => translateX.setValue(0), GONE_DELAY);
					});
					return;
				}
				settle();
			},
			onPanResponderTerminate: settle
		});
	}, [
		drag,
		onClose,
		still,
		suspensions,
		translateX,
		width
	]);
	return <Animated.View testID="swipe-back" style={[overlay ? styles.overlay : styles.sheet, { transform: [{ translateX }] }]} {...responder.panHandlers}>
		<SwipeBackSuspension.Provider value={suspensions.add}>{children}</SwipeBackSuspension.Provider>
	</Animated.View>;
}
