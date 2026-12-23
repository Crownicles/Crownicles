import { ReactNode } from "react";
import {
	Animated, StyleSheet, View
} from "react-native";
import {
	FightCue, FIGHT_OUTCOMES
} from "@/src/display/FightMotion";
import { Theme } from "@/src/design/Theme";
import { i18n } from "@/src/translations/i18n";
import { fightChoreography } from "@/src/display/FightChoreography";
import { FightStageLayout } from "@/src/display/FightStageLayout";
import { FightActionEffects } from "@/src/components/FightActionEffects";
import {
	createStyles, paletteColor, useColors
} from "@/src/design/ThemeContext";

/** Half the width of the text, which stays centred on the fighter unless the edge of the stage is nearer. */
const MISS_HALF_WIDTH = 56;

/** How far below the middle of a portrait a miss is written. */
const MISS_DROP = 30;

const useStyles = createStyles(colors => ({
	layer: {
		...StyleSheet.absoluteFill, zIndex: 3, overflow: "hidden"
	},
	flash: {
		position: "absolute", left: 0, right: 0, borderRadius: Theme.radius
	},
	miss: {
		position: "absolute", width: MISS_HALF_WIDTH * 2, textAlign: "center", fontFamily: Theme.fonts.bold, fontSize: 12, color: colors.muted
	}
}));

type EffectProps = {
	cue: FightCue; progress: Animated.Value; layout: FightStageLayout; width: number;
};

/** Where a text centred on a fighter starts, kept whole inside the stage. */
function centredOn(x: number, halfWidth: number, stageWidth: number): number {
	return Math.max(0, Math.min(stageWidth - halfWidth * 2, x - halfWidth));
}

function effectOpacity(progress: Animated.Value): Animated.AnimatedInterpolation<number> {
	return progress.interpolate({
		inputRange: [
			0,
			0.4,
			0.44,
			0.85,
			1
		],
		outputRange: [
			0,
			0,
			1,
			1,
			0
		]
	});
}

export function FightEffects({
	cue, progress, layout, width
}: EffectProps): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const failedAtSource = cue.outcome === FIGHT_OUTCOMES.FIZZLED;
	const lands = cue.outcome !== FIGHT_OUTCOMES.PREPARED;
	const missedSide = failedAtSource ? cue.actor : cue.target;
	return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.layer} testID={`fight-effect-${cue.motion}`}>
		{!cue.missed && lands
			? <Animated.View style={[
				styles.flash, {
					...layout.cards[cue.target],
					backgroundColor: paletteColor(colors, cue.color),
					opacity: progress.interpolate({
						inputRange: [
							0,
							0.28,
							0.4,
							0.64,
							1
						],
						outputRange: [
							0,
							0,
							0.13,
							0.04,
							0
						]
					})
				}
			]} />
			: null}
		<View style={StyleSheet.absoluteFill}>
			<FightActionEffects cue={cue} progress={progress} layout={layout} choreography={fightChoreography(cue)} />
			{cue.missed
				? <Animated.Text style={[
					styles.miss, {
						left: centredOn(layout.points[missedSide].x, MISS_HALF_WIDTH, width), top: layout.points[missedSide].y + MISS_DROP, opacity: effectOpacity(progress)
					}
				]}>{i18n.t(failedAtSource ? "app:battle.noEffect" : "app:battle.missed")}</Animated.Text>
				: null}
		</View>
	</View>;
}
