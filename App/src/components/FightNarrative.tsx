import { ReactNode } from "react";
import {
	StyleProp, Text, TextStyle, View
} from "react-native";
import {
	PaletteColor, Theme
} from "@/src/design/Theme";
import { AppIcons } from "@/src/AppIcons";
import { storySpans } from "@/src/display/Markdown";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const useStyles = createStyles(colors => ({
	strong: {
		fontFamily: Theme.fonts.bold, color: colors.ink
	},
	emphasis: { fontStyle: "italic" },
	code: {
		fontFamily: Theme.fonts.semiBold, backgroundColor: colors.wash, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	chips: {
		flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8
	},
	centered: {
		justifyContent: "center", marginTop: Theme.spacing.xs
	},
	chip: {
		flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.wash
	},
	chipText: {
		fontFamily: Theme.fonts.semiBold, fontSize: 12, lineHeight: 16, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	dot: {
		width: 6, height: 6, borderRadius: 3
	}
}));

const CHIP_TONES = {
	damage: "redInk", gain: "greenInk", breath: "blue", neutral: "ink"
} as const satisfies Record<string, PaletteColor>;

export function FightNarrative({
	children, style, numberOfLines
}: {
	children: string; style?: StyleProp<TextStyle>; numberOfLines?: number;
}): ReactNode {
	const styles = useStyles();
	return <Text style={style} numberOfLines={numberOfLines}>{storySpans(children).map(span => <Text key={span.id} style={[
		span.strong && styles.strong,
		span.emphasis && styles.emphasis,
		span.code && styles.code
	]}>{span.text}</Text>)}</Text>;
}

export type FightEffectTone = keyof typeof CHIP_TONES;

/**
 * Numeric outcomes read better as chips than as inline code: a nested `Text` cannot carry padding
 * in React Native, so the markdown rendering is unpacked into a real container here.
 */
export function FightEffectChips({
	effects, centered = false
}: {
	effects: {
		id: string; tone: FightEffectTone; text: string; iconPath?: string;
	}[];
	centered?: boolean;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	if (!effects.length) {
		return null;
	}
	return <View style={[styles.chips, centered && styles.centered]}>
		{effects.map(effect => {
			const icon = effect.iconPath ? AppIcons.getIconOrNull(effect.iconPath) : null;
			return <View key={effect.id} style={styles.chip}>
				{icon ? <TwemojiIcon emoji={icon} size={13} /> : <View style={[styles.dot, { backgroundColor: colors[CHIP_TONES[effect.tone]] }]} />}
				<Text style={[styles.chipText, { color: colors[CHIP_TONES[effect.tone]] }]}>{storySpans(effect.text).map(span => span.text)
					.join("")}</Text>
			</View>;
		})}
	</View>;
}
