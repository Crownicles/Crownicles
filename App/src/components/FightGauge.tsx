import {
	ReactNode, useEffect, useState
} from "react";
import {
	Animated, Easing, Text, View
} from "react-native";
import { useMeasuredWidth } from "@/src/design/useMeasuredWidth";
import { LucideIcon } from "@/src/design/FightIcons";
import {
	PaletteColor, Theme
} from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	splitLeadingEmoji, TwemojiText
} from "@/src/design/TwemojiText";
import { formatNumber } from "@/src/display/Amounts";
import { i18n } from "@/src/translations/i18n";
import { createStyles } from "@/src/design/ThemeContext";

const GAUGE_DURATION = 360;
const TRACK_HEIGHT = 8;
const useStyles = createStyles(colors => ({
	top: {
		flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 4, marginBottom: 6
	},
	label: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	value: {
		fontFamily: Theme.fonts.bold, fontSize: 12, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	track: {
		backgroundColor: colors.line, overflow: "hidden"
	},
	fill: {
		height: "100%", borderRadius: 4
	},
	lossTrail: {
		position: "absolute", top: 0, left: 0, width: "100%", opacity: 0.28
	},
	unmeasured: { opacity: 0 },
	resourceTitle: {
		fontFamily: Theme.fonts.semiBold, fontSize: 12, color: colors.ink
	},
	meterLabel: {
		flexDirection: "row", alignItems: "center", gap: 5
	}
}));

const LABEL_ICON_SIZE = 15;
const LABEL_EMOJI_SIZE = 12;

/** Game texts open with their emoji: a line icon replaces it, otherwise it takes the icon slot, and the label its title style. */
function GaugeLabel({
	label, color, icon: Icon, emoji
}: {
	label: string; color: string; icon?: LucideIcon; emoji?: string;
}): ReactNode {
	const styles = useStyles();
	const {
		emoji: leading, text
	} = splitLeadingEmoji(label);
	const drawn = Icon ? undefined : emoji ?? leading;
	return <View style={styles.meterLabel}>
		{Icon ? <Icon size={LABEL_ICON_SIZE} color={color} /> : null}
		{drawn ? <TwemojiIcon emoji={drawn} size={LABEL_ICON_SIZE} /> : null}
		<TwemojiText textStyle={Icon ?? drawn ? styles.resourceTitle : styles.label} emojiSize={LABEL_EMOJI_SIZE}>{text}</TwemojiText>
	</View>;
}

/** How long the energy just lost stays drawn behind what is left, in a colour of its own. */
type LossMark = {
	color: string; holdMs: number;
};

export function GaugeTrack({
	ratio, color, reducedMotion = false, height = TRACK_HEIGHT, loss
}: {
	ratio: number; color: string; reducedMotion?: boolean; height?: number; loss?: LossMark;
}): ReactNode {
	const styles = useStyles();
	const [fill] = useState(() => new Animated.Value(ratio));
	const track = useMeasuredWidth();
	const holdMs = loss?.holdMs ?? 0;
	useEffect(() => {
		const animation = Animated.timing(fill, {
			toValue: ratio, duration: reducedMotion ? 0 : GAUGE_DURATION, delay: reducedMotion ? 0 : holdMs, easing: Easing.out(Easing.cubic), useNativeDriver: true
		});
		animation.start();
		return (): void => animation.stop();
	}, [
		fill,
		holdMs,
		ratio,
		reducedMotion
	]);
	return <View style={[
		styles.track, {
			height, borderRadius: height / 2
		}
	]} onLayout={track.onLayout}>
		<Animated.View style={[
			styles.fill,
			styles.lossTrail,
			{
				backgroundColor: loss?.color ?? color,
				transform: [
					{ translateX: fill.interpolate({
						inputRange: [0, 1], outputRange: [-track.width, 0]
					}) }
				]
			},
			track.width === 0 && styles.unmeasured
		]} />
		<View testID="fight-gauge-fill" style={[
			styles.fill, {
				backgroundColor: color, width: `${ratio * 100}%`, borderRadius: height / 2
			}
		]} />
	</View>;
}

/** Under these shares of its maximum, what is left is a worry, then a danger. */
const GAUGE_ALERTS = {
	low: 1 / 2, critical: 1 / 3
} as const;

/** How well a fighter still stands, in a colour: the same scale on both sides. */
export function energyColor(ratio: number): PaletteColor {
	if (ratio <= GAUGE_ALERTS.critical) {
		return "red";
	}
	return ratio <= GAUGE_ALERTS.low ? "gold" : "green";
}

export function gaugeRatio(value: number, max: number | undefined): number {
	return max ? Math.max(0, Math.min(1, value / max)) : 1;
}

export function FightGauge({
	label, value, max, color, reducedMotion = false, icon, emoji, amount
}: {
	label: string;
	value: number;
	max?: number;
	color: string;
	reducedMotion?: boolean;
	icon?: LucideIcon;
	emoji?: string;

	/** How the value is written, when it is not a count out of its maximum. */
	amount?: string;
}): ReactNode {
	const styles = useStyles();
	const written = amount ?? (max === undefined
		? formatNumber(value)
		: i18n.t("app:profile.formats.progress", {
			value, max
		}));
	return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ text: written }}>
		<View style={styles.top}>
			<GaugeLabel label={label} color={color} {...icon ? { icon } : {}} {...emoji ? { emoji } : {}} />
			<Text style={styles.value} adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1}>{written}</Text></View>
		<GaugeTrack ratio={gaugeRatio(value, max)} color={color} reducedMotion={reducedMotion} />
	</View>;
}
