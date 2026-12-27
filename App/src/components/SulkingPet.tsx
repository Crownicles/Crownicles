import {
	ReactNode, useEffect, useState
} from "react";
import {
	Animated, Easing, View
} from "react-native";
import { AppIcons } from "@/src/AppIcons";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { createStyles } from "@/src/design/ThemeContext";
import { useReducedMotion } from "@/src/store/useReducedMotion";

const PET_SIZE = 76;
const HEART_SIZE = 30;
const SCENE_MS = 2_300;
const WHOLE_HEART = "\u2764\uFE0F";

const useStyles = createStyles(() => ({
	scene: {
		height: 148, alignItems: "center", justifyContent: "flex-end", paddingBottom: Theme.spacing.sm
	},
	heart: {
		position: "absolute", top: Theme.spacing.xs
	}
}));

/** Each step of the scene, as a share of its length: two hops, a slump, a heart that breaks, and the pet turns its back. */
const STEPS = {
	hops: [
		0,
		0.08,
		0.15,
		0.23,
		0.3
	],
	slump: [0.35, 0.55],
	heart: [
		0.41,
		0.52,
		0.59,
		0.6
	],
	broken: [
		0.59,
		0.6,
		0.7,
		0.82
	],
	turn: [0.85, 0.96]
};

function held(progress: Animated.Value, inputRange: number[], outputRange: number[]): Animated.AnimatedInterpolation<number> {
	return progress.interpolate({
		inputRange, outputRange, extrapolate: "clamp"
	});
}

/** Left at home, the pet stamps, hangs its head as a heart breaks above it, then turns its back. Forgiving, it only tilts its head. */
export function SulkingPet({
	emoji, play, forgiving
}: {
	emoji: string; play: number; forgiving: boolean;
}): ReactNode {
	const styles = useStyles();
	const reducedMotion = useReducedMotion();
	const [progress] = useState(() => new Animated.Value(0));
	useEffect(() => {
		if (reducedMotion) {
			progress.setValue(1);
			return undefined;
		}
		if (play === 0) {
			return undefined;
		}
		progress.setValue(0);
		const scene = Animated.timing(progress, {
			toValue: 1, duration: SCENE_MS, easing: Easing.linear, useNativeDriver: true
		});
		scene.start();
		return (): void => scene.stop();
	}, [
		progress,
		play,
		reducedMotion
	]);
	const tilt = progress.interpolate({
		inputRange: STEPS.slump, outputRange: ["0deg", forgiving ? "8deg" : "-9deg"], extrapolate: "clamp"
	});
	return <View style={styles.scene} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="pet-sulk">
		{forgiving
			? null
			: <>
				<Animated.View style={[
					styles.heart, {
						opacity: held(progress, STEPS.heart, [
							0,
							1,
							1,
							0
						]),
						transform: [
							{ scale: held(progress, STEPS.heart, [
								0,
								1,
								1.15,
								1.15
							]) }
						]
					}
				]}><TwemojiIcon emoji={WHOLE_HEART} size={HEART_SIZE} /></Animated.View>
				<Animated.View style={[
					styles.heart, {
						opacity: held(progress, STEPS.broken, [
							0,
							1,
							1,
							0
						]),
						transform: [
							{ translateY: held(progress, STEPS.broken, [
								0,
								0,
								4,
								26
							]) }
						]
					}
				]}><TwemojiIcon emoji={AppIcons.getIcon("expedition.disliked")} size={HEART_SIZE} /></Animated.View>
			</>}
		<Animated.View style={{ transform: [
			{ translateY: held(progress, STEPS.hops, [
				0,
				-14,
				0,
				-14,
				0
			]) },
			{ rotate: tilt },
			{ scaleX: forgiving ? 1 : held(progress, STEPS.turn, [1, -1]) },
			{ scaleY: forgiving ? 1 : held(progress, STEPS.slump, [1, 0.93]) }
		] }}><TwemojiIcon emoji={emoji} size={PET_SIZE} /></Animated.View>
	</View>;
}
