import { ReactNode } from "react";
import {
	Pressable, Text, View
} from "react-native";
import { Sounds } from "@/src/audio/Sounds";
import { Haptics } from "@/src/design/Haptics";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { CountBadge } from "@/src/design/Primitives";
import { useLargeText } from "@/src/design/useLargeText";
import { i18n } from "@/src/translations/i18n";

/** A segment may wear the game emoji of what it shows, the way Discord labels its own sections. */
export type Segment<Value extends string> = {
	value: Value; label: string; icon?: string; badge?: number;
};

const useStyles = createStyles(colors => ({
	container: {
		flexDirection: "row", padding: Theme.spacing.xs, gap: Theme.spacing.xs, backgroundColor: colors.line, borderRadius: Theme.radius, marginTop: Theme.spacing.md, marginBottom: Theme.spacing.lg
	},
	segment: {
		flex: 1, minWidth: 0, minHeight: Theme.dimensions.touchTarget, paddingHorizontal: Theme.spacing.xs, paddingVertical: Theme.spacing.sm, alignItems: "center", justifyContent: "center", gap: 3, borderRadius: Theme.spacing.sm
	},
	selected: { backgroundColor: colors.paper },
	heading: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.xs
	},
	label: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.muted, textAlign: "center", letterSpacing: 0
	},
	selectedLabel: { color: colors.ink }
}));

const SEGMENT_ICON_SIZE = 18;

const SMALLEST_LABEL_SCALE = 0.75;

/** A name may wrap between its words, never inside one: on a narrow screen it is written smaller instead. */
function linesOf(label: string): number {
	return label.includes(" ") ? 2 : 1;
}

/**
 * Large text cuts inside a word rather than shrink, as long as the name holds on its two lines: split between its
 * words beforehand, near the middle, each line can only shrink.
 */
export function splitName(label: string): string[] {
	const spaces = [...label].flatMap((letter, index) => letter === " " ? [index] : []);
	if (spaces.length === 0) {
		return [label];
	}
	const middle = label.length / 2;
	const cut = spaces.reduce((best, space) => Math.abs(space - middle) < Math.abs(best - middle) ? space : best);
	return [label.slice(0, cut), label.slice(cut + 1)];
}

function badgeOf(option: Segment<string>): number {
	return option.badge ?? 0;
}

/** A segment shown as an emoji alone, holding rewards or written in two parts needs its name said aloud */
function segmentAccessibility(option: Segment<string>, named: boolean): {
	accessibilityLabel?: string; accessibilityHint?: string;
} {
	if (badgeOf(option) > 0) {
		return {
			accessibilityLabel: option.label, accessibilityHint: i18n.t("app:common.toCollect", { count: badgeOf(option) })
		};
	}
	return named ? { accessibilityLabel: option.label } : {};
}

function SegmentHeading({ option }: { option: Segment<string> }): ReactNode {
	const styles = useStyles();
	if (!option.icon && badgeOf(option) === 0) {
		return null;
	}
	return <View style={styles.heading}>
		{option.icon ? <TwemojiIcon emoji={option.icon} size={SEGMENT_ICON_SIZE} /> : null}
		<CountBadge count={badgeOf(option)} />
	</View>;
}

export function SegmentedControl<Value extends string>({
	options, value, onChange, label, iconsOnly = false
}: {
	options: readonly Segment<Value>[];
	value: Value;
	onChange: (value: Value) => void;
	label: string;

	/** Too many segments for their names: each shows its emoji, and the screen names the chosen one. */
	iconsOnly?: boolean;
}): ReactNode {
	const styles = useStyles();
	const largeText = useLargeText();
	return <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.container}>
		{options.map(option => <Pressable
			key={option.value}
			accessibilityRole="tab"
			{...segmentAccessibility(option, iconsOnly || largeText)}
			accessibilityState={{ selected: option.value === value }}
			style={[styles.segment, option.value === value && styles.selected]}
			onPress={(): void => {
				if (option.value !== value) {
					Haptics.selection();
					Sounds.play("notch");
				}
				onChange(option.value);
			}}
		>
			<SegmentHeading option={option} />
			{iconsOnly
				? null
				: (largeText ? splitName(option.label) : [option.label]).map(line => <Text
					key={line}
					numberOfLines={largeText ? 1 : linesOf(line)}
					adjustsFontSizeToFit
					minimumFontScale={SMALLEST_LABEL_SCALE}
					style={[styles.label, option.value === value && styles.selectedLabel]}
				>
					{line}
				</Text>)}
		</Pressable>)}
	</View>;
}
