import {
	ReactNode, useRef
} from "react";
import {
	ScrollView, ScrollViewInstance, Text, View
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { FightEventIcon } from "@/src/components/FightDetails";
import {
	fighterDisplayName, fightEntryTitle, fightImpactLabel, fightLineOutcome
} from "@/src/display/Fight";
import {
	FIGHT_OUTCOMES, fightCue
} from "@/src/display/FightMotion";
import { joinFacts } from "@/src/display/Facts";
import { i18n } from "@/src/translations/i18n";

/** A line of the exchange, with the space under it. */
export const EXCHANGE_LINE_HEIGHT = 28;
const LINE_EMBLEM_SIZE = 18;

const useStyles = createStyles(colors => ({
	badge: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, paddingHorizontal: Theme.spacing.sm, paddingVertical: 2, borderRadius: Theme.spacing.sm, overflow: "hidden"
	},
	critical: {
		backgroundColor: colors.goldWash, color: colors.goldInk
	},
	missed: {
		backgroundColor: colors.wash, color: colors.muted
	},
	recap: {
		alignSelf: "stretch", flexGrow: 0, flexShrink: 1
	},
	recapContent: { paddingHorizontal: Theme.spacing.xs },
	earlier: {
		alignSelf: "stretch", paddingHorizontal: Theme.spacing.xs, opacity: 0.65
	},
	exchangeLine: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, minHeight: EXCHANGE_LINE_HEIGHT
	},

	/** Whose doing it was, in the colour of their breath and energy: blue for the player, red for the opponent. */
	side: {
		width: 3, height: 16, borderRadius: 2
	},
	sideSelf: { backgroundColor: colors.blue },
	sideOpponent: { backgroundColor: colors.red },
	lineTitle: {
		flexGrow: 1, flexShrink: 1, fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.body, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	lineWords: {
		flexShrink: 2, fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	lineNumber: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	loss: { color: colors.redInk },
	gain: { color: colors.greenInk }
}));

/** A critical hit or a miss said in one word, where the story would have taken a sentence. */
export function OutcomeBadge({ record }: { record: FightLogRecord }): ReactNode {
	const styles = useStyles();
	const cue = fightCue(record.entry);
	if (cue.critical) {
		return <Text style={[styles.badge, styles.critical]}>{i18n.t("app:battle.critical")}</Text>;
	}
	if (!cue.missed) {
		return null;
	}
	return <Text style={[styles.badge, styles.missed]}>{i18n.t(cue.outcome === FIGHT_OUTCOMES.FIZZLED ? "app:battle.noEffect" : "app:battle.missed")}</Text>;
}

/** One event of the exchange on one line: on whose side, what, and what it did. */
function ExchangeLine({ record }: { record: FightLogRecord }): ReactNode {
	const styles = useStyles();
	const { entry } = record;
	const {
		numbers, words
	} = fightLineOutcome(entry);
	return <View style={styles.exchangeLine} accessible accessibilityLabel={joinFacts([
		fighterDisplayName(entry.fighter),
		fightEntryTitle(entry),
		words,
		...numbers.map(({ impact }) => fightImpactLabel(impact))
	])} testID="fight-scene-line">
		<View style={[styles.side, entry.fighter.isSelf ? styles.sideSelf : styles.sideOpponent]} />
		<FightEventIcon entry={entry} size={LINE_EMBLEM_SIZE} />
		<Text style={styles.lineTitle} numberOfLines={1}>{fightEntryTitle(entry)}</Text>
		<OutcomeBadge record={record} />
		{words ? <Text style={styles.lineWords} numberOfLines={1}>{words}</Text> : null}
		{numbers.map(number => <Text key={`${number.impact.source}:${number.impact.kind}`} style={[
			styles.lineNumber,
			number.tone === "loss" && styles.loss,
			number.tone === "gain" && styles.gain
		]}>{fightImpactLabel(number.impact)}</Text>)}
	</View>;
}

/** What the player reads before acting: every event since their last move, none left out, the latest at the bottom. */
export function ExchangeRecap({ entries }: { entries: FightLogRecord[] }): ReactNode {
	const styles = useStyles();
	const scroll = useRef<ScrollViewInstance>(null);
	return <ScrollView
		ref={scroll}
		style={styles.recap}
		contentContainerStyle={styles.recapContent}
		onContentSizeChange={(): void => scroll.current?.scrollToEnd({ animated: false })}
		testID="fight-scene-recap"
	>{entries.map(record => <ExchangeLine key={record.sequence} record={record} />)}</ScrollView>;
}

/** What came before the event being played, as many lines as there is room for. */
export function EarlierEvents({
	entries, room
}: {
	entries: FightLogRecord[]; room: number;
}): ReactNode {
	const styles = useStyles();
	const shown = room > 0 ? entries.slice(-room) : [];
	return shown.length > 0
		? <View style={styles.earlier}>{shown.map(record => <ExchangeLine key={record.sequence} record={record} />)}</View>
		: null;
}
