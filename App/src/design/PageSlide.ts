import {
	createContext, useContext, useEffect, useState
} from "react";
import {
	Animated, useWindowDimensions
} from "react-native";
import { useReducedMotion } from "@/src/store/useReducedMotion";

/** The one of the pages iOS pushes itself, which open beside these. */
const PUSH_SPRING = {
	stiffness: 1_000, damping: 500, mass: 3, overshootClamping: true, restDisplacementThreshold: 10, restSpeedThreshold: 10, useNativeDriver: true
} as const;
const SWEEP_DURATION = 170;

/** How long a page gone off the screen may take to go away, before it is shown again rather than left blank. */
const GONE_DELAY = 300;

type SlideTerms = {
	onClose: () => void;
	width: number;

	/** Comes in and goes out by itself, as a pushed page; otherwise it is there at once, and only follows the finger. */
	slides: boolean;

	/** The page cannot be left for now. */
	held: boolean;
};

/** Where a page stands on its way in and out; it outlives every render, as its animations do. */
class PageSlide {
	public readonly translateX: Animated.Value;

	private arrived = false;

	private leaving = false;

	private mounted = false;

	private goneTimer: ReturnType<typeof setTimeout> | null = null;

	public constructor(private terms: SlideTerms) {
		this.translateX = new Animated.Value(terms.slides ? terms.width : 0);
	}

	public get held(): boolean { return this.terms.held; }

	public readonly mount = (): () => void => {
		this.mounted = true;
		return (): void => {
			this.mounted = false;
			clearTimeout(this.goneTimer ?? undefined);
		};
	};

	public adopt(terms: SlideTerms): void {
		const stoppedSliding = this.terms.slides && !terms.slides;
		this.terms = terms;

		// The phone says late that it wants no movement: the page on its way in is put in its place.
		if (stoppedSliding && !this.leaving) {
			this.translateX.setValue(0);
		}
	}

	/** Comes in the first time it is on screen. Later, a page closed by a drag that some tab still holds is put back in its place. */
	public readonly show = (): void => {
		if (this.terms.slides && !this.arrived) {
			this.settle();
		}
		else {
			this.translateX.setValue(0);
		}
		this.arrived = true;
	};

	public readonly settle = (): void => {
		Animated.spring(this.translateX, {
			...PUSH_SPRING, toValue: 0
		}).start();
	};

	/** Asked to go: once is enough, however many times the button is pressed. */
	public readonly leave = (): void => {
		if (this.leaving || this.terms.held) {
			return;
		}
		if (!this.terms.slides) {
			this.terms.onClose();
			return;
		}
		this.go(Animated.spring(this.translateX, {
			...PUSH_SPRING, toValue: this.terms.width
		}));
	};

	/** Goes on with the finger that threw it out. */
	public readonly sweep = (): void => {
		this.go(Animated.timing(this.translateX, {
			toValue: this.terms.width, duration: SWEEP_DURATION, useNativeDriver: true
		}));
	};

	private go(way: Animated.CompositeAnimation): void {
		this.leaving = true;
		way.start(({ finished }) => {
			// Caught by a finger, or put away by someone else meanwhile.
			if (!finished || !this.mounted) {
				this.leaving = false;
				return;
			}
			this.terms.onClose();
			this.goneTimer = setTimeout(() => {
				this.leaving = false;
				this.translateX.setValue(0);
			}, GONE_DELAY);
		});
	}
}

export function usePageSlide({
	onClose, slides, held
}: Omit<SlideTerms, "width">): PageSlide {
	const { width } = useWindowDimensions();
	const moves = !useReducedMotion() && slides;
	const [slide] = useState(() => new PageSlide({
		onClose, width, slides: moves, held
	}));
	useEffect(() => slide.mount(), [slide]);
	useEffect(() => slide.adopt({
		onClose, width, slides: moves, held
	}), [
		slide,
		onClose,
		width,
		moves,
		held
	]);
	return slide;
}

export const LeavePage = createContext<() => void>(() => undefined);

/** Leaves the page the way it came, for whatever closes it from within. */
export function useLeavePage(): () => void {
	return useContext(LeavePage);
}
