import {
	ReactNode, useEffect, useState
} from "react";
import {
	Animated, Text, View
} from "react-native";
import { FightLogRecord } from "@/src/store/FightStore";
import { useReducedMotion } from "@/src/store/useReducedMotion";
import { Theme } from "@/src/design/Theme";
import { createStyles } from "@/src/design/ThemeContext";
import { FightEventIcon } from "@/src/components/FightDetails";
import { formatNumber } from "@/src/display/Amounts";
import { joinFacts } from "@/src/display/Facts";
import {
	energyChange, exchangeEnergy
} from "@/src/display/FightExchange";
import {
	FightSide, fightCue
} from "@/src/display/FightMotion";
import { i18n } from "@/src/translations/i18n";

/** The opponent's losses are told first, then the player's own. */
const ENTRANCE_DELAY_MS: Readonly<Record<FightSide, number>> = {
	opponent: 100, self: 600
};
const ENTRANCE = {
	from: 0.75, friction: 6, tension: 120
} as const;
const COUNT = {
	durationMs: 550, stepMs: 30
} as const;
const CAUSE_ICON_SIZE = 20;

const useStyles = createStyles(colors => ({
	row: {
		flex: 1, alignSelf: "stretch", flexDirection: "row", gap: Theme.spacing.sm
	},
	panel: {
		flex: 1, alignItems: "center", justifyContent: "center", gap: Theme.spacing.xs, paddingHorizontal: Theme.spacing.sm, borderRadius: Theme.radius
	},
	opponent: { backgroundColor: colors.blueInk },
	self: { backgroundColor: colors.redInk },
	label: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.bodySmall, color: colors.paper
	},
	lost: {
		fontFamily: Theme.fonts.extraBold, fontSize: 42, lineHeight: 48, letterSpacing: -1, color: colors.paper, fontVariant: ["tabular-nums"]
	},
	panelTight: { gap: 0 },
	lostTight: {
		fontSize: 26, lineHeight: 30
	},
	causes: {
		flexDirection: "row", alignItems: "center", gap: 7, minHeight: CAUSE_ICON_SIZE
	},
	gained: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, color: colors.paper, fontVariant: ["tabular-nums"]
	}
}));

/** Counts up to a number, at once when motion is reduced. */
function useCountUp(target: number, {
	delayMs, still
}: {
	delayMs: number; still: boolean;
}): number {
	const [share, setShare] = useState(still ? 1 : 0);
	useEffect(() => {
		if (still) {
			return undefined;
		}
		const start = Date.now() + delayMs;
		const step = setInterval(() => {
			const elapsed = Math.min(1, Math.max(0, (Date.now() - start) / COUNT.durationMs));
			setShare(elapsed);
			if (elapsed === 1) {
				clearInterval(step);
			}
		}, COUNT.stepMs);
		return (): void => clearInterval(step);
	}, [delayMs, still]);
	return Math.round(target * (still ? 1 : share));
}

function usePanelEntrance(delayMs: number, still: boolean): Animated.Value {
	const [shown] = useState(() => new Animated.Value(still ? 1 : 0));
	useEffect(() => {
		Animated.sequence([
			Animated.delay(still ? 0 : delayMs), Animated.spring(shown, {
				toValue: 1, friction: ENTRANCE.friction, tension: ENTRANCE.tension, useNativeDriver: true
			})
		]).start();
	}, [
		delayMs,
		shown,
		still
	]);
	return shown;
}

type TallyProps = {
	records: FightLogRecord[]; opponentName: string; tight: boolean;
};

/** What the exchange did to one fighter: how much energy it cost them, by what, and what they got back. */
function TallyPanel({
	side, records, opponentName, tight
}: TallyProps & { side: FightSide }): ReactNode {
	const styles = useStyles();
	const still = useReducedMotion();
	const delayMs = ENTRANCE_DELAY_MS[side];
	const {
		lost, gained
	} = exchangeEnergy(records, side);
	const counted = useCountUp(lost, {
		delayMs, still
	});
	const shown = usePanelEntrance(delayMs, still);
	const label = side === "self" ? i18n.t("app:battle.losses.self") : i18n.t("app:battle.losses.opponent", { name: opponentName });
	const regained = gained > 0 ? `+${formatNumber(gained)}` : null;
	return <Animated.View
		accessible
		accessibilityLabel={joinFacts([`${label} ${formatNumber(lost)}`, regained])}
		testID={`fight-tally-${side}`}
		style={[
			styles.panel,
			tight && styles.panelTight,
			styles[side],
			{
				opacity: shown.interpolate({
					inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: "clamp"
				}),
				transform: [
					{ scale: shown.interpolate({
						inputRange: [0, 1], outputRange: [ENTRANCE.from, 1]
					}) }
				]
			}
		]}
	>
		<Text style={styles.label} numberOfLines={1}>{label}</Text>
		<Text style={[styles.lost, tight && styles.lostTight]}>{formatNumber(counted)}</Text>
		{tight
			? null
			: <View style={styles.causes}>
				{records.filter(({ entry }) => energyChange(fightCue(entry), side).lost > 0).map(({
					sequence, entry
				}) => <FightEventIcon key={sequence} entry={entry} size={CAUSE_ICON_SIZE} />)}
				{regained ? <Text style={styles.gained}>{regained}</Text> : null}
			</View>}
	</Animated.View>;
}

/** The turn in two numbers, each in the colour of whoever dealt it. */
export function FightTally(props: TallyProps): ReactNode {
	const styles = useStyles();
	return <View style={styles.row} testID="fight-tally">
		<TallyPanel side="opponent" {...props} />
		<TallyPanel side="self" {...props} />
	</View>;
}
