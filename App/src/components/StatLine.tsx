import { ReactNode } from "react";
import {
	StyleSheet, Text, TextProps, useWindowDimensions, View
} from "react-native";
import { UnitIcon } from "@/src/components/UnitIcon";
import { formatSignedNumber } from "@/src/display/Amounts";
import {
	heldBack, lockedFigure, spokenHeldBack
} from "@/src/display/HeldBack";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { TwemojiText } from "@/src/design/TwemojiText";

const DELTA_WIDTH = 52;
const VALUE_WIDTH = 64;

/**
 * A figure and the full value under its lock, side by side. On a narrow phone or in larger text, one goes under the other
 * rather than push the name away.
 */
const HELD_BACK_WIDTH = 82;
const HELD_BACK_FROM_SCREEN = 390;

/** The columns grow with the text, up to where two of them still leave room for the name of the figure. */
const COLUMN_TEXT: Pick<TextProps, "maxFontSizeMultiplier"> = { maxFontSizeMultiplier: FIXED_FRAME_TEXT_SCALE };

/** Beside two columns the name gives way before it is cut: "Déf…" would name nothing. */
const BESIDE_COLUMNS: Pick<TextProps, "maxFontSizeMultiplier" | "adjustsFontSizeToFit"> = {
	...COLUMN_TEXT, adjustsFontSizeToFit: true
};

function useColumnScale(): number {
	return Math.min(Math.max(useWindowDimensions().fontScale, 1), FIXED_FRAME_TEXT_SCALE);
}

function useValueWidth(heldBackColumns: boolean): number {
	const width = VALUE_WIDTH * useColumnScale();
	const roomy = useWindowDimensions().width >= HELD_BACK_FROM_SCREEN;
	return heldBackColumns && roomy ? Math.max(width, HELD_BACK_WIDTH) : width;
}

const useStyles = createStyles(colors => ({
	line: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, paddingVertical: Theme.spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line
	},
	last: { borderBottomWidth: 0 },
	label: {
		flex: 1, minWidth: 0, fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.rowSubtitle, color: colors.muted
	},
	valueBox: {
		flexShrink: 1, flexDirection: "row", alignItems: "baseline", gap: Theme.spacing.xs
	},
	column: {
		flexShrink: 0, flexWrap: "wrap", justifyContent: "flex-end"
	},
	value: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, color: colors.ink, fontVariant: ["tabular-nums"], textAlign: "right"
	},
	compared: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.rowTitle, color: colors.muted, fontVariant: ["tabular-nums"], textAlign: "right"
	},
	capped: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	delta: {
		textAlign: "right", fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.caption, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	gain: { color: colors.greenInk },
	loss: { color: colors.redInk },
	columns: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, paddingBottom: Theme.spacing.xs
	},
	columnsLabel: { flex: 1 },
	columnHead: { alignItems: "flex-end" },
	columnTag: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	columnTagFresh: { color: colors.goldInk }
}));

/** One column per item compared, headed by which one it is: two shields share an emoji. The gap column stays unnamed. */
export type StatColumn = {
	tag: string; name: string;
};

function StatColumnHead({
	column, heldBackColumns, fresh = false
}: {
	column: StatColumn; heldBackColumns: boolean; fresh?: boolean;
}): ReactNode {
	const styles = useStyles();
	const width = useValueWidth(heldBackColumns);
	return <View style={[styles.columnHead, { width }]} accessible accessibilityLabel={`${column.tag}, ${column.name}`}>
		<Text style={[styles.columnTag, fresh && styles.columnTagFresh]} numberOfLines={1} adjustsFontSizeToFit {...COLUMN_TEXT}>{column.tag}</Text>
	</View>;
}

export function StatColumns({
	compared, shown, heldBackColumns = false
}: {
	compared: StatColumn;
	shown: StatColumn;

	/** Some figure of the comparison is held back: every line keeps room for its full value. */
	heldBackColumns?: boolean;
}): ReactNode {
	const styles = useStyles();
	const scale = useColumnScale();
	return <View style={styles.columns}>
		<View style={styles.columnsLabel} />
		<StatColumnHead column={compared} heldBackColumns={heldBackColumns} />
		<StatColumnHead column={shown} heldBackColumns={heldBackColumns} fresh />
		<View style={{ width: DELTA_WIDTH * scale }} />
	</View>;
}

/** How far a value stands from the one it is compared with, coloured by whether it would be a gain. */
export function StatDelta({
	value, reference
}: {
	value: number; reference: number;
}): ReactNode {
	const styles = useStyles();
	const scale = useColumnScale();
	const delta = value - reference;
	return <Text {...COLUMN_TEXT} style={[
		styles.delta,
		{ width: DELTA_WIDTH * scale },
		delta > 0 && styles.gain,
		delta < 0 && styles.loss
	]}>{delta === 0 ? "" : formatSignedNumber(delta)}</Text>;
}

/** A figure, then its full value under a lock when the player's level holds it back; a screen reader is told both at once. */
function HeldBackFigure({
	capped, value, column, heldBackColumns, children
}: {
	capped: string | undefined; value: string; column: boolean; heldBackColumns: boolean; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	const width = useValueWidth(heldBackColumns);
	return <View
		style={[styles.valueBox, column && [styles.column, { width }]]}
		{...capped === undefined
			? {}
			: {
				accessible: true, accessibilityLabel: spokenHeldBack(heldBack(capped, value))
			}}
	>
		{children}
		{capped === undefined ? null : <TwemojiText textStyle={styles.capped} {...COLUMN_TEXT}>{lockedFigure(capped)}</TwemojiText>}
	</View>;
}

/**
 * One figure on its own line: the game emoji of its unit, its name, its value. A value the player's
 * level holds back shows its full value after it, under a lock, as Discord does.
 */
export function StatLine({
	unit, label, value, capped, compared, comparedCapped, heldBackColumns = false, last = false, children
}: {
	unit?: string;
	label: string;
	value: string;
	capped?: string;

	/** The same figure on the item compared with, in its own column before the value. */
	compared?: string;

	/** Its full value, when the player's level holds it back too. */
	comparedCapped?: string;

	/** As in the heads of the columns. */
	heldBackColumns?: boolean;
	last?: boolean;

	/** Drawn after the value: a gap to a compared item or class. */
	children?: ReactNode;
}): ReactNode {
	const styles = useStyles();
	return <View style={[styles.line, last && styles.last]}>
		{unit ? <UnitIcon unit={unit} size={15} /> : null}
		<Text style={styles.label} numberOfLines={1} {...compared === undefined ? {} : BESIDE_COLUMNS}>{label}</Text>
		{compared === undefined
			? null
			: <HeldBackFigure capped={comparedCapped} value={compared} heldBackColumns={heldBackColumns} column><Text style={styles.compared} {...COLUMN_TEXT}>{compared}</Text></HeldBackFigure>}
		<HeldBackFigure capped={capped} value={value} heldBackColumns={heldBackColumns} column={compared !== undefined}>
			<TwemojiText textStyle={styles.value} {...COLUMN_TEXT}>{value}</TwemojiText>
		</HeldBackFigure>
		{children}
	</View>;
}
