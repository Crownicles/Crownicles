import {
	ReactNode, useState
} from "react";
import {
	Pressable, Text, TextStyle, View
} from "react-native";
import { ProfileRes } from "ws-packets/src/fromServer/profile/ProfileRes";
import { AppIcons } from "@/src/AppIcons";
import {
	AMOUNT_UNITS, AmountUnit, formatNumber
} from "@/src/display/Amounts";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { joinFacts } from "@/src/display/Facts";
import {
	spokenAmount, unitName
} from "@/src/display/Units";
import {
	EntryRow, ExpandableList, QuestionSheet
} from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { usePlayerProfile } from "@/src/store/usePlayerProfile";
import { requestReportView } from "@/src/store/useReportActions";
import { GAME_ENTITIES } from "@/src/store/GameEntities";
import { useGameQuery } from "@/src/store/useGameQuery";
import { ReportTravelSummaryRes } from "ws-packets/src/fromServer/report/ReportTravelSummaryRes";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const FULL_RATIO = 1;
const PURSE_ICON_SIZE = 26;

/** The figures the purse explains: the points give way to the energy on the island. */
const PURSE_UNITS = {
	SCORE: "score", ENERGY: "energy", ...AMOUNT_UNITS
} as const;
type PurseUnit = typeof PURSE_UNITS[keyof typeof PURSE_UNITS];

const useStyles = createStyles(colors => ({
	band: {
		backgroundColor: colors.paper,
		borderBottomWidth: 1,
		borderBottomColor: colors.line,
		paddingTop: Theme.spacing.sm
	},
	vitals: {
		flexDirection: "row",
		alignItems: "center",
		gap: Theme.spacing.lg,
		paddingHorizontal: Theme.spacing.xl,
		paddingBottom: Theme.spacing.vitalsBottom
	},
	vital: {
		flex: 1,
		minWidth: 0
	},
	vitalHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: Theme.spacing.titleGap,
		marginBottom: Theme.spacing.xs
	},
	vitalLabel: {
		color: colors.muted,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.vitalLabel,
		letterSpacing: Theme.letterSpacing.vitalLabel
	},
	vitalValue: {
		color: colors.ink,
		fontFamily: Theme.fonts.semiBold,
		fontSize: Theme.fontSize.vitalLabel,
		letterSpacing: Theme.letterSpacing.vitalLabel
	},
	track: {
		height: Theme.dimensions.vitalBarHeight,
		borderRadius: Theme.pillRadius,
		backgroundColor: colors.line,
		overflow: "hidden"
	},
	fill: {
		height: "100%",
		borderRadius: Theme.pillRadius
	},
	wallet: {
		flexDirection: "row",
		gap: Theme.spacing.titleGap,
		paddingHorizontal: Theme.spacing.xl,
		paddingBottom: Theme.spacing.walletBottom
	},
	chip: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.wash,
		borderRadius: Theme.pillRadius,
		paddingVertical: Theme.spacing.chipVertical,
		paddingHorizontal: Theme.spacing.chipHorizontal
	},
	chipText: {
		color: colors.ink,
		fontFamily: Theme.fonts.bold,
		fontSize: Theme.fontSize.caption,
		letterSpacing: Theme.letterSpacing.chip
	},
	emojiLabel: {
		flexDirection: "row",
		alignItems: "center",
		gap: Theme.spacing.xs
	},
	score: { alignItems: "flex-end" },
	pressed: { opacity: 0.7 },
	scoreValue: {
		color: colors.ink,
		fontFamily: Theme.fonts.bold,
		fontSize: Theme.fontSize.rowTitle,
		fontVariant: ["tabular-nums"]
	}
}));

function ratioOf(current: number, max: number): number {
	return max <= 0 ? FULL_RATIO : current / max;
}

/** These labels hold on one line: centring the emoji on it beats the baseline an inline image sits on. */
function EmojiLabel({
	emoji, text, textStyle, size
}: {
	emoji: string; text: string; textStyle: TextStyle; size: number;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.emojiLabel}>
		<TwemojiIcon emoji={emoji} size={size} />
		<Text style={textStyle} numberOfLines={1} maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE}>{text}</Text>
	</View>;
}

function Vital({
	icon, label, current, max, color
}: {
	icon: string;
	label: string;
	current: number;
	max: number;
	color: string;
}): ReactNode {
	const styles = useStyles();
	const amount = `${formatNumber(current)} / ${formatNumber(max)}`;
	return (
		<View style={styles.vital} accessible accessibilityLabel={label} accessibilityValue={{ text: amount }}>
			<View style={styles.vitalHead}>
				<EmojiLabel emoji={icon} text={label} textStyle={styles.vitalLabel} size={Theme.fontSize.vitalLabel} />
				<Text style={styles.vitalValue} maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE}>{amount}</Text>
			</View>
			<View style={styles.track}>
				<View style={[
					styles.fill, {
						width: `${Math.min(1, Math.max(0, ratioOf(current, max))) * 100}%`,
						backgroundColor: color
					}
				]} />
			</View>
		</View>
	);
}

type PurseEntry = {
	unit: AmountUnit; value: number;
};

function Chip({
	unit, value
}: PurseEntry): ReactNode {
	const styles = useStyles();
	return (
		<View style={styles.chip}>
			<EmojiLabel emoji={AppIcons.getIcon(`unitValues.${unit}`)} text={formatNumber(value)} textStyle={styles.chipText} size={Theme.fontSize.caption} />
		</View>
	);
}

/** The total points rank the player against everyone: the figure worth keeping in sight. */
function Score({ score }: { score: number }): ReactNode {
	const styles = useStyles();
	return (
		<View style={styles.score} accessible accessibilityLabel={i18n.t("app:vitals.points")} accessibilityValue={{ text: formatNumber(score) }} testID="vitals-score">
			<Text style={styles.vitalLabel} maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE}>{i18n.t("app:vitals.points")}</Text>
			<EmojiLabel emoji={AppIcons.getIcon("unitValues.score")} text={formatNumber(score)} textStyle={styles.scoreValue} size={Theme.fontSize.rowTitle} />
		</View>
	);
}

/** What each figure of the band is for, as the band never says it: the emojis alone are not known to a new player. */
function PurseSheet({
	units, onClose
}: {
	units: PurseUnit[]; onClose: () => void;
}): ReactNode {
	return <QuestionSheet title={i18n.t("app:vitals.purse.title")} onClose={onClose} testID="purse-sheet">
		<ExpandableList>{units.map(unit => <EntryRow
			key={unit}
			emblem={<TwemojiIcon emoji={AppIcons.getIcon(`unitValues.${unit}`)} size={PURSE_ICON_SIZE} />}
			title={unit === PURSE_UNITS.SCORE ? i18n.t("app:vitals.points") : unitName(unit)}
			subtitle={i18n.t(`app:vitals.purse.${unit}`)}
		/>)}</ExpandableList>
	</QuestionSheet>;
}

type TravelEnergy = ReportTravelSummaryRes["energy"];

function VitalsBand({
	profile, energy
}: {
	profile: ProfileRes; energy: TravelEnergy | undefined;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const [explained, setExplained] = useState(false);
	const explain = (): void => setExplained(true);
	const wallet: PurseEntry[] = [
		{
			unit: AMOUNT_UNITS.MONEY, value: profile.money
		},
		{
			unit: AMOUNT_UNITS.GEM, value: profile.missions.gems
		},
		...profile.tokens
			? [
				{
					unit: AMOUNT_UNITS.TOKEN, value: profile.tokens.value
				}
			]
			: []
	];
	return <>
		<Pressable accessible={false} onPress={explain} style={({ pressed }) => [styles.band, pressed && styles.pressed]} testID="vitals-band">
			<View style={styles.vitals}>
				<Vital
					icon={AppIcons.getIcon("unitValues.health")}
					label={i18n.t("app:vitals.health")}
					current={profile.health.value}
					max={profile.health.max}
					color={colors.red}
				/>
				{energy?.show
					? <Vital
						icon={AppIcons.getIcon("unitValues.energy")}
						label={i18n.t("app:vitals.energy")}
						current={energy.current}
						max={energy.max}
						color={colors.green}
					/>
					: <Score score={profile.rank.score} />}
			</View>
			<Pressable
				accessibilityRole="button"
				accessibilityLabel={i18n.t("app:vitals.purse.title")}
				accessibilityValue={{ text: joinFacts(wallet.map(({
					unit, value
				}) => spokenAmount(value, unit))) }}
				onPress={explain}
				style={({ pressed }) => [styles.wallet, pressed && styles.pressed]}
			>{wallet.map(entry => <Chip key={entry.unit} {...entry} />)}</Pressable>
		</Pressable>
		{explained ? <PurseSheet units={[energy?.show ? PURSE_UNITS.ENERGY : PURSE_UNITS.SCORE, ...wallet.map(({ unit }) => unit)]} onClose={(): void => setExplained(false)} /> : null}
	</>;
}

/**
 * Health, total points (or energy, on the island) and purse, kept above the adventure content.
 *
 * Reads the shared profile rather than taking values from the screen below it: the same numbers
 * are shown whichever adventure state is on screen, and a resolved action refreshes both at once.
 */
export function PlayerVitals(): ReactNode {
	const state = usePlayerProfile();
	const report = useGameQuery(GAME_ENTITIES.REPORT, requestReportView);

	// On the island and its boat the report tells the energy left for the fights, in place of the points.
	const energy = report.status === "ready" ? report.data.travel?.energy : undefined;
	return state.status === "ready" ? <VitalsBand profile={state.data} energy={energy} /> : null;
}
