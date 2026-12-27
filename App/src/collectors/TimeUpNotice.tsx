import {
	ReactNode, useState
} from "react";
import {
	Text, View
} from "react-native";
import { BIG_EVENT_END_POSSIBILITY_ID } from "ws-packets/src/fromServer/collectors";
import { eventSilence } from "@/src/collectors/EventSilence";
import { Clock3 } from "@/src/design/FightIcons";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { i18n } from "@/src/translations/i18n";

const CLOCK_SIZE = 20;

const useStyles = createStyles(colors => ({
	inset: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, padding: Theme.spacing.lg, borderRadius: Theme.radius, backgroundColor: colors.goldWash
	},
	words: { flex: 1 },
	title: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.goldInk
	},
	text: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.rowSubtitle, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.ink
	}
}));

/** Above the story of an event nobody answered: without it, the player would take its end for the effect of a choice. */
export function TimeUpNotice({
	possibilityId, drawnAtRandom = false
}: {
	possibilityId: string;

	/** An affection chose for the player: the time had nothing to do with it. */
	drawnAtRandom?: boolean;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const [silent] = useState(eventSilence.isKept);
	if (!silent || drawnAtRandom || possibilityId !== BIG_EVENT_END_POSSIBILITY_ID) {
		return null;
	}
	return <View style={styles.inset} accessible testID="event-time-up">
		<Clock3 size={CLOCK_SIZE} color={colors.goldInk} />
		<View style={styles.words}>
			<Text style={styles.title}>{i18n.t("app:collector.timeUp.title")}</Text>
			<Text style={styles.text}>{i18n.t("app:collector.timeUp.text")}</Text>
		</View>
	</View>;
}
