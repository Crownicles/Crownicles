import { ReactNode } from "react";
import {
	Pressable, ScrollView, StyleSheet, Text, View
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcons } from "@/src/AppIcons";
import { Sounds } from "@/src/audio/Sounds";
import {
	CapsuleTab, DIMMED_OPACITY, TabGlyph, useRingProgress
} from "@/src/components/CapsuleTabBar";
import { Haptics } from "@/src/design/Haptics";
import { RAIL_WIDTH } from "@/src/design/Layout";
import {
	CountBadge, oneWordFit
} from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { i18n } from "@/src/translations/i18n";

const ENTRY_HEIGHT = 52;
const GLYPH_SIZE = 32;
const NEW_MARK_SIZE = 8;

/** The rail keeps its width: past this size, the longest names would lose their end. */
const LARGEST_NAME_SCALE = 1.6;

const useStyles = createStyles(colors => ({
	rail: {
		position: "absolute",
		top: 0,
		bottom: 0,
		left: 0,
		width: RAIL_WIDTH,
		backgroundColor: colors.paper,
		borderRightWidth: StyleSheet.hairlineWidth,
		borderRightColor: colors.line
	},
	content: {
		flexGrow: 1, gap: Theme.spacing.xs, paddingHorizontal: Theme.spacing.md
	},
	identity: {
		paddingHorizontal: Theme.spacing.sm, paddingBottom: Theme.spacing.xl
	},
	tabs: {
		flex: 1, gap: Theme.spacing.xs
	},
	entry: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, height: ENTRY_HEIGHT, paddingHorizontal: Theme.spacing.md, borderRadius: ENTRY_HEIGHT / 2
	},
	open: { backgroundColor: colors.selection },
	pressed: { opacity: 0.6 },

	/** An event holds the player where they are: the other tabs wait. */
	held: { opacity: DIMMED_OPACITY },
	glyph: {
		width: GLYPH_SIZE, height: GLYPH_SIZE, alignItems: "center", justifyContent: "center"
	},
	name: {
		flex: 1, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, color: colors.ink
	},
	nameOpen: { color: colors.selectionInk },
	newMark: {
		width: NEW_MARK_SIZE, height: NEW_MARK_SIZE, borderRadius: NEW_MARK_SIZE / 2, backgroundColor: colors.gold
	}
}));

function RailEntry({
	tab, focused, held, onPress
}: {
	tab: CapsuleTab; focused: boolean; held: boolean; onPress: () => void;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const ring = useRingProgress(tab.progress);
	return <Pressable
		onPress={onPress}
		disabled={held}
		accessibilityRole="tab"
		accessibilityLabel={tab.title}
		accessibilityState={{
			selected: focused, disabled: held || tab.dimmed === true
		}}
		{...tab.badge ? { accessibilityValue: { text: i18n.t("app:common.toCollect", { count: tab.badge }) } } : {}}
		style={({ pressed }) => [
			styles.entry,
			focused && styles.open,
			(held || tab.dimmed) && styles.held,
			pressed && styles.pressed
		]}
		testID={`rail-tab-${tab.name}`}
	>
		<View style={styles.glyph}><TabGlyph tab={tab} color={focused ? colors.selectionInk : colors.muted} ring={ring} /></View>
		<Text style={[styles.name, focused && styles.nameOpen]} maxFontSizeMultiplier={LARGEST_NAME_SCALE} {...oneWordFit(tab.title)}>{tab.title}</Text>
		{tab.badge ? <CountBadge count={tab.badge} /> : null}
		{tab.isNew && !focused && !tab.badge ? <View style={styles.newMark} testID="rail-new-mark" /> : null}
	</Pressable>;
}

/** The tabs of a wide screen, standing on its side with their names: who plays on top, the settings at the foot. */
export function SideRail({
	tabs, focused, held, identity, onSelect, onSettings
}: {
	tabs: readonly CapsuleTab[];
	focused: string;

	/** The story under way must be finished before leaving it. */
	held: boolean;
	identity: ReactNode;
	onSelect: (name: string) => void;
	onSettings: () => void;
}): ReactNode {
	const styles = useStyles();
	const insets = useSafeAreaInsets();
	const select = (name: string): void => {
		Haptics.selection();
		Sounds.play("tab");
		onSelect(name);
	};
	return <View style={styles.rail} testID="side-rail">
		<ScrollView testID="side-rail-content" contentContainerStyle={[
			styles.content, {
				paddingTop: insets.top + Theme.spacing.xl, paddingBottom: insets.bottom + Theme.spacing.lg, paddingLeft: insets.left + Theme.spacing.md
			}
		]}>
			<View style={styles.identity}>{identity}</View>
			<View style={styles.tabs} accessibilityRole="tablist">
				{tabs.map(tab => <RailEntry
					key={tab.name}
					tab={tab}
					focused={tab.name === focused}
					held={held && tab.name !== focused}
					onPress={(): void => select(tab.name)}
				/>)}
			</View>
			<Pressable accessibilityRole="button" onPress={onSettings} style={({ pressed }) => [styles.entry, pressed && styles.pressed]} testID="rail-settings">
				<View style={styles.glyph}><TwemojiIcon emoji={AppIcons.getIcon("other.gear")} size={Theme.fontSize.hero} /></View>
				<Text style={styles.name} maxFontSizeMultiplier={LARGEST_NAME_SCALE} {...oneWordFit(i18n.t("app:settings.title"))}>{i18n.t("app:settings.title")}</Text>
			</Pressable>
		</ScrollView>
	</View>;
}
