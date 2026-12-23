import { ReactNode } from "react";
import {
	Animated, StyleSheet, View
} from "react-native";
import {
	FightCue, FightImpact, FIGHT_OUTCOMES
} from "@/src/display/FightMotion";
import { Theme } from "@/src/design/Theme";
import { fightImpactLabel } from "@/src/display/Fight";
import { i18n } from "@/src/translations/i18n";
import { fightChoreography } from "@/src/display/FightChoreography";
import { FightStageLayout } from "@/src/display/FightStageLayout";
import { FightActionEffects } from "@/src/components/FightActionEffects";
import {
	createStyles, paletteColor, useColors
} from "@/src/design/ThemeContext";

/** Half the width of a number, which stays centred on the fighter unless the edge of the stage is nearer. */
const IMPACT_HALF_WIDTH = 44;
const MISS_HALF_WIDTH = 56;

/** How far above and below the middle of a portrait the numbers and the misses are written. */
const IMPACT_RISE = 4;
const MISS_DROP = 30;

const useStyles = createStyles(colors => ({
	layer: {
		...StyleSheet.absoluteFill, zIndex: 3, overflow: "hidden"
	},
	flash: {
		position: "absolute", left: 0, right: 0, borderRadius: Theme.radius
	},
	impact: {
		position: "absolute", minWidth: IMPACT_HALF_WIDTH * 2, alignItems: "center"
	},
	amount: {
		fontFamily: Theme.fonts.extraBold,
		fontSize: 24,
		lineHeight: 30,
		textAlign: "center",
		textShadowColor: colors.paper,
		textShadowRadius: 4,
		textShadowOffset: {
			width: 0, height: 1
		}
	},
	critical: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.caption, color: colors.redInk, backgroundColor: colors.paper, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4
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

function ImpactNumber({
	impact, cue, progress, layout, width, position
}: EffectProps & {
	impact: FightImpact; position: number;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const negative = impact.kind === "damage" ? impact.amount > 0 : impact.amount < 0;
	const color = negative ? colors.red : impact.kind === "breath" ? colors.blue : colors.green;
	const amount = fightImpactLabel(impact);
	return <Animated.View style={[
		styles.impact, {
			left: centredOn(layout.points[impact.side].x, IMPACT_HALF_WIDTH, width),
			top: layout.points[impact.side].y - IMPACT_RISE,
			opacity: progress.interpolate({
				inputRange: [
					0,
					0.4,
					0.43,
					0.8,
					1
				],
				outputRange: [
					0,
					0,
					1,
					1,
					0
				]
			}),
			transform: [
				{ translateY: progress.interpolate({
					inputRange: [0, 1], outputRange: [position * 25, position * 25 - 34]
				}) }, { scale: progress.interpolate({
					inputRange: [
						0,
						0.4,
						0.6,
						1
					],
					outputRange: [
						0.6,
						1.15,
						1,
						1
					]
				}) }
			]
		}
	]}>
		{cue.critical && impact.side === cue.target && position === 0 ? <Animated.Text style={styles.critical}>{i18n.t("app:battle.critical")}</Animated.Text> : null}
		<Animated.Text style={[styles.amount, { color }]}>{amount}</Animated.Text>
	</Animated.View>;
}

export function FightEffects({
	cue, progress, layout, width
}: EffectProps): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const impacts = cue.impacts;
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
			{impacts.map((impact, index) => <ImpactNumber key={`${impact.source}:${impact.kind}`} impact={impact} cue={cue} progress={progress} layout={layout} width={width} position={impacts.slice(0, index).filter(previous => previous.side === impact.side).length} />)}
		</View>
	</View>;
}
