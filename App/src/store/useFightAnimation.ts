import {
	useEffect, useEffectEvent, useRef, useState
} from "react";
import { Animated } from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import {
	FightEmphasis, fightEmphasis
} from "@/src/display/FightExchange";
import {
	FightCue, fightCue, isHeavyMotion, FIGHT_SPEEDS, FightSpeed
} from "@/src/display/FightMotion";

const ANIMATION_DURATION = 780;
const HEAVY_ANIMATION_DURATION = 920;
const REDUCED_ANIMATION_DURATION = 120;

/** A pet or a state comes along with a move: it takes less of the player's time. */
const MINOR_DURATION_SHARE = 0.7;
const IMPACT_PROGRESS = 0.4;
const NORMAL_DURATION_MULTIPLIER = 2;
export type FightAnimation = {
	progress: Animated.Value; cue?: FightCue; reducedMotion: boolean;
};
type AnimationCallbacks = {
	onImpact: () => void; onComplete: () => void;
};
type AnimationCursor = {
	sequence?: number; impacted: boolean;
};
type AnimationSegment = AnimationCallbacks & {
	duration: number; slowdown: number;
};

/** The part of a memorable blow played in slow motion, from its impact on, and how many times slower. */
const SLOW_MOTION = {
	from: 0.43, to: 0.62
} as const;
const SLOWDOWNS: Readonly<Record<FightEmphasis, number>> = {
	critical: 4, knockout: 6
};

function animationDuration(cue: FightCue | undefined, reducedMotion: boolean, speed: FightSpeed): number {
	if (reducedMotion) {
		return REDUCED_ANIMATION_DURATION;
	}
	const full = isHeavyMotion(cue?.motion) ? HEAVY_ANIMATION_DURATION : ANIMATION_DURATION;
	const base = cue?.pet || cue?.periodic ? full * MINOR_DURATION_SHARE : full;
	return speed === FIGHT_SPEEDS.FAST ? base : base * NORMAL_DURATION_MULTIPLIER;
}

/** How much of the time has gone by when the animation is at this point, the slow part counted as many times as it is slower. */
function elapsedAt(progress: number, slowdown: number): number {
	const slow = Math.max(0, Math.min(progress, SLOW_MOTION.to) - SLOW_MOTION.from);
	return progress + slow * (slowdown - 1);
}

/** The reverse: where the animation is once that much time has gone by. */
function progressAt(elapsed: number, slowdown: number): number {
	const slowEnd = elapsedAt(SLOW_MOTION.to, slowdown);
	if (elapsed <= SLOW_MOTION.from) {
		return elapsed;
	}
	return elapsed >= slowEnd ? SLOW_MOTION.to + elapsed - slowEnd : SLOW_MOTION.from + (elapsed - SLOW_MOTION.from) / slowdown;
}

/** What is left to play from a point, as the time it takes and the pace it follows. */
export function remainingMotion(from: number, slowdown: number): {
	length: number; easing: (time: number) => number;
} {
	const start = elapsedAt(from, slowdown);
	const length = Math.max(0, elapsedAt(1, slowdown) - start);
	return {
		length, easing: time => from >= 1 ? 1 : (progressAt(start + time * length, slowdown) - from) / (1 - from)
	};
}

function playAnimationSegment(progress: Animated.Value, segment: AnimationSegment, cursor: AnimationCursor): () => void {
	let disposed = false;
	let animation: Animated.CompositeAnimation | undefined;
	const listener = progress.addListener(({ value }) => {
		if (cursor.impacted || value < IMPACT_PROGRESS) {
			return;
		}
		cursor.impacted = true;
		segment.onImpact();
	});
	progress.stopAnimation(value => {
		if (disposed) {
			return;
		}
		const {
			length, easing
		} = remainingMotion(value, segment.slowdown);
		animation = Animated.timing(progress, {
			toValue: 1, duration: segment.duration * length, easing, useNativeDriver: true
		});
		animation.start(({ finished }) => {
			if (finished && !disposed) {
				segment.onComplete();
			}
		});
	});
	return (): void => {
		disposed = true;
		progress.removeListener(listener);
		animation?.stop();
	};
}

export function useFightAnimation(record: FightLogRecord | undefined, callbacks: AnimationCallbacks, reducedMotion: boolean, speed: FightSpeed = FIGHT_SPEEDS.NORMAL): FightAnimation {
	const [progress] = useState(() => new Animated.Value(0));
	const cursor = useRef<AnimationCursor>({ impacted: false });
	const finish = useEffectEvent(callbacks.onComplete);
	const hit = useEffectEvent(callbacks.onImpact);
	const cue = record ? fightCue(record.entry) : undefined;
	const duration = animationDuration(cue, reducedMotion, speed);
	const emphasis = record && !reducedMotion ? fightEmphasis(record) : null;
	const slowdown = emphasis ? SLOWDOWNS[emphasis] : 1;
	const sequence = record?.sequence;
	useEffect(() => {
		if (cursor.current.sequence !== sequence) {
			cursor.current = {
				sequence, impacted: false
			};
			progress.setValue(0);
		}
		return sequence === undefined
			? undefined
			: playAnimationSegment(progress, {
				duration, slowdown, onImpact: hit, onComplete: finish
			}, cursor.current);
	}, [
		sequence,
		duration,
		slowdown,
		progress
	]);
	return {
		progress, ...cue ? { cue } : {}, reducedMotion
	};
}
