import {
	ReactNode, useState
} from "react";
import {
	Pressable, Text, View
} from "react-native";
import { Wind } from "@/src/design/FightIcons";
import {
	FightFighter, FighterAffection
} from "ws-packets/src/objects/Fight";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import {
	FIXED_FRAME_TEXT_SCALE, Theme
} from "@/src/design/Theme";
import { AppIcons } from "@/src/AppIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	ExpandableList, Fact, QuestionSheet
} from "@/src/design/Sections";
import {
	SectionHeader, StoryNote
} from "@/src/design/Primitives";
import {
	alterationState, fighterDisplayName, fighterSubtitle, fightActionName
} from "@/src/display/Fight";
import { fighterState } from "@/src/display/FightSpeech";
import { fightVictim } from "@/src/display/FightExchange";
import { petShortField } from "@/src/display/PetDisplay";
import { formatNumber } from "@/src/display/Amounts";
import {
	affectionIcon
} from "@/src/display/Affections";
import { FIGHTER_CARD_PADDING } from "@/src/display/FightStageLayout";
import {
	AFFECTION_PERSPECTIVES, fightAffection
} from "@/src/display/FightAffections";
import { i18n } from "@/src/translations/i18n";
import { useCompactFight } from "@/src/components/FightControls";
import {
	energyColor, GaugeTrack, gaugeRatio
} from "@/src/components/FightGauge";
import { FightAnimation } from "@/src/store/useFightAnimation";
import {
	fighterIcon, FightPortrait
} from "@/src/components/FightPortrait";
import { useLargeText } from "@/src/design/useLargeText";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const COMBAT_STATS = [
	{ key: "attack" },
	{ key: "defense" },
	{ key: "speed" }
] as const;

const STAT_EMOJI_SIZE = 22;

/** The attacks a fighter can use, with the breath each one costs. */
export type FighterActions = [string, number][];

/** Breath is spent a notch at a time, so it is drawn as notches: the player sees at once what they can afford. */
const BREATH_NOTCH_GAP = 2;
const TARGET_RING_WIDTH = 2;
const useStyles = createStyles(colors => ({
	card: {
		borderRadius: Theme.radius, backgroundColor: colors.wash, padding: FIGHTER_CARD_PADDING - TARGET_RING_WIDTH, borderWidth: TARGET_RING_WIDTH, borderColor: "transparent", gap: Theme.spacing.sm
	},

	/** The one being hit. */
	target: { borderColor: colors.red },
	head: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm
	},

	/** The player faces the opponent: their portrait is on the side of their own bubbles. */
	headMirrored: { flexDirection: "row-reverse" },

	/** One line for all; in large text the figures go under the name. */
	headWrapped: { flexWrap: "wrap" },
	nameRow: {
		flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 6
	},
	nameAlone: { flexBasis: "65%" },
	name: {
		flexShrink: 1, fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, lineHeight: 20, color: colors.ink
	},
	alteration: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm, paddingVertical: Theme.spacing.xs, paddingHorizontal: Theme.spacing.sm, borderRadius: Theme.radius / 2, backgroundColor: colors.blueWash
	},
	alterationText: {
		flex: 1, fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.ink
	},
	alterationName: { fontFamily: Theme.fonts.bold },
	level: {
		flexShrink: 0, fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: 16, color: colors.muted
	},
	statRow: {
		flexDirection: "row", justifyContent: "space-around", paddingVertical: Theme.spacing.md, gap: Theme.spacing.md
	},
	stat: {
		alignItems: "center", gap: 7
	},
	statValue: {
		fontFamily: Theme.fonts.bold, fontSize: 18, color: colors.ink
	},
	statLabel: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.caption, color: colors.muted
	},
	liveStats: {
		flexDirection: "row", gap: Theme.spacing.sm
	},
	liveStat: {
		flexDirection: "row", alignItems: "center", gap: 3, minWidth: 0
	},
	liveValue: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.bodySmall, lineHeight: 17, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	meter: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.sm
	},
	track: { flex: 1 },
	meterValue: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, lineHeight: 18, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	meterSide: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	breathValue: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.caption, lineHeight: 16, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	notches: {
		flex: 1, flexDirection: "row", gap: BREATH_NOTCH_GAP, height: 7
	},
	notch: {
		flex: 1, borderRadius: 2, backgroundColor: colors.line
	},
	compactCard: { gap: 6 },
	pressed: { opacity: 0.7 }
}));

const ENERGY_TRACK_HEIGHT = 12;

/** The energy a blow took stays in red behind what is left, long enough to be seen. */
const ENERGY_LOSS_HOLD_MS = 500;

/** The state the fighter is in and what it does, under the figures it explains, for as long as it lasts. */
function AlterationBand({
	alteration, side
}: {
	alteration: string; side: string;
}): ReactNode {
	const styles = useStyles();
	const icon = AppIcons.getIconOrNull(`fightActions.${alteration}`);
	const {
		name, effect
	} = alterationState(alteration);
	return <View style={styles.alteration} testID={`fight-alteration-${side}`}>
		{icon ? <TwemojiIcon emoji={icon} size={18} /> : null}
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.alterationText}><Text style={styles.alterationName}>{name}</Text>{effect ? `  ${effect}` : ""}</Text>
	</View>;
}

/** The affection that weighs on a figure during the whole fight, drawn next to it. */
function AffectedStatMark({
	fighter, stat
}: {
	fighter: FightFighter; stat: "attack" | "defense" | "speed";
}): ReactNode {
	const { affectedStats } = fighter;
	const icon = affectedStats?.stats.includes(stat) ? affectionIcon(affectedStats.affectionId) : null;
	return icon ? <TwemojiIcon emoji={icon} size={11} /> : null;
}

function FighterCombatStats({ fighter }: { fighter: FightFighter }): ReactNode {
	const styles = useStyles();
	const side = fighter.isSelf ? "self" : "opponent";
	return <View style={styles.liveStats}>{COMBAT_STATS.map(({ key }) => <View
		key={key}
		style={styles.liveStat}
		accessible
		accessibilityLabel={`${i18n.t(`app:arena.stats.${key}`)} ${formatNumber(fighter.stats[key])}`}
		testID={`fight-stat-${key}-${side}`}
	>
		<TwemojiIcon emoji={AppIcons.getIcon(`unitValues.${key}`)} size={13} />
		<AffectedStatMark fighter={fighter} stat={key} />
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.liveValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{formatNumber(fighter.stats[key])}</Text>
	</View>)}</View>;
}

function FighterName({
	fighter, alone
}: {
	fighter: FightFighter; alone: boolean;
}): ReactNode {
	const styles = useStyles();
	return <View style={[
		styles.nameRow,
		fighter.isSelf && styles.headMirrored,
		alone && styles.nameAlone
	]}>
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{fighterDisplayName(fighter)}</Text>
		{fighter.level === undefined ? null : <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.level} numberOfLines={1}>{i18n.t("app:battle.level", { level: fighter.level })}</Text>}
	</View>;
}

function EnergyMeter({
	fighter, reducedMotion
}: {
	fighter: FightFighter; reducedMotion: boolean;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const {
		power, maxEnergy
	} = fighter.stats;
	const ratio = gaugeRatio(power, maxEnergy);
	return <View style={styles.meter} accessibilityRole="progressbar" accessibilityLabel={i18n.t("app:arena.energy")} accessibilityValue={{
		now: power, ...maxEnergy === undefined ? {} : { max: maxEnergy }
	}} testID={`fight-stat-energy-${fighter.isSelf ? "self" : "opponent"}`}>
		<View style={styles.track}>
			<GaugeTrack
				ratio={ratio}
				color={colors[energyColor(ratio)]}
				reducedMotion={reducedMotion}
				height={ENERGY_TRACK_HEIGHT}
				loss={{
					color: colors.red, holdMs: ENERGY_LOSS_HOLD_MS
				}}
			/>
		</View>
		<TwemojiIcon emoji={AppIcons.getIcon("unitValues.energy")} size={14} />
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.meterValue} numberOfLines={1}>{formatNumber(power)}{maxEnergy === undefined ? null : <Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.meterSide}>{` / ${formatNumber(maxEnergy)}`}</Text>}</Text>
	</View>;
}

/** The breath left against its maximum, one notch per point. What the next turn gives back is told by the details. */
function BreathMeter({ fighter }: { fighter: FightFighter }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const {
		breath, maxBreath, breathRegen
	} = fighter.stats;
	return <View style={styles.meter} accessibilityRole="progressbar" accessibilityLabel={i18n.t("app:arena.breath")} accessibilityHint={i18n.t("app:battle.breathRegen", { count: breathRegen })} accessibilityValue={{
		now: breath, max: maxBreath
	}} testID={`fight-stat-breath-${fighter.isSelf ? "self" : "opponent"}`}>
		<Wind size={15} color={colors.blue} />
		<View style={styles.notches}>
			{Array.from({ length: Math.max(maxBreath, 1) }, (_, notch) => <View key={notch} style={[styles.notch, notch < breath && { backgroundColor: colors.blue }]} />)}
		</View>
		<Text maxFontSizeMultiplier={FIXED_FRAME_TEXT_SCALE} style={styles.breathValue}>{i18n.t("app:profile.formats.progress", {
			value: breath, max: maxBreath
		})}</Text>
	</View>;
}

/** Every attack the fighter may play and its breath cost: a boss gains some with its level. */
function FighterAttacks({ actions }: { actions: FighterActions }): ReactNode {
	return <>
		<SectionHeader>{i18n.t("app:arena.attacks")}</SectionHeader>
		<ExpandableList>{actions.map(([actionId, cost]) => {
			const icon = AppIcons.getIconOrNull(`fightActions.${actionId}`);
			return <Fact key={actionId} label={icon ? `${icon} ${fightActionName(actionId)}` : fightActionName(actionId)} value={formatNumber(cost)} unit="breath" />;
		})}</ExpandableList>
	</>;
}

/** What a fighter brings along: their pet, what their affection does to them, and the attacks they may play. */
export type FighterCompany = {
	pet?: OwnedPet; affection?: FighterAffection; actions: FighterActions;
};

function FighterStats({
	fighter, pet, affection, actions, onClose
}: FighterCompany & {
	fighter: FightFighter; onClose: () => void;
}): ReactNode {
	const styles = useStyles();
	const icon = fighterIcon(fighter);
	return <QuestionSheet
		caption={i18n.t("app:arena.details")}
		title={fighterDisplayName(fighter)}
		subtitle={fighterSubtitle(fighter)}
		{...icon ? { emblem: <TwemojiIcon emoji={icon} size={Theme.dimensions.headerIcon} /> } : {}}
		onClose={onClose}
	>
		<View style={styles.statRow}>{COMBAT_STATS.map(({ key }) => <View key={key} style={styles.stat}><TwemojiIcon emoji={AppIcons.getIcon(`unitValues.${key}`)} size={STAT_EMOJI_SIZE} /><Text style={styles.statValue}>{formatNumber(fighter.stats[key])}</Text><Text style={styles.statLabel}>{i18n.t(`app:arena.stats.${key}`)}</Text></View>)}</View>
		<ExpandableList>
			{fighter.stats.maxEnergy === undefined
				? null
				: <Fact label={i18n.t("app:arena.energy")} value={i18n.t("app:profile.formats.progress", {
					value: fighter.stats.power, max: fighter.stats.maxEnergy
				})} unit="energy" />}
			<Fact label={i18n.t("app:arena.breath")} value={i18n.t("app:profile.formats.progress", {
				value: fighter.stats.breath, max: fighter.stats.maxBreath
			})} unit="breath" />
			<Fact label={i18n.t("app:arena.stats.breathRegen")} value={`+${formatNumber(fighter.stats.breathRegen)}`} unit="breath" />
			{fighter.alteration ? <Fact label={i18n.t("app:arena.effects.newAlteration")} value={alterationState(fighter.alteration).name} /> : null}
			{fighter.glory === undefined ? null : <Fact label={i18n.t("app:arena.glory")} value={formatNumber(fighter.glory)} unit="glory" />}
			{pet ? <Fact label={i18n.t("app:arena.pet")} value={petShortField(pet)} /> : null}
		</ExpandableList>
		{affection ? <StoryNote>{fightAffection(affection, AFFECTION_PERSPECTIVES.FIGHTER)}</StoryNote> : null}
		{actions.length > 0 ? <FighterAttacks actions={actions} /> : null}
	</QuestionSheet>;
}

export function FightFighterCard({
	fighter, pet, affection, actions, animation, onHeight
}: FighterCompany & {
	fighter: FightFighter; animation: FightAnimation; onHeight: (height: number) => void;
}): ReactNode {
	const styles = useStyles();
	const [expanded, setExpanded] = useState(false);
	const compact = useCompactFight();
	const large = useLargeText();
	const side = fighter.isSelf ? "self" : "opponent";
	const targeted = animation.cue !== undefined && fightVictim(animation.cue) === side;
	return <View testID={`fight-fighter-${side}`} onLayout={(event): void => onHeight(event.nativeEvent.layout.height)}>
		<Pressable accessibilityRole="button" accessibilityLabel={`${i18n.t("app:arena.details")} : ${fighterDisplayName(fighter)}`} accessibilityValue={{ text: fighterState(fighter) }} onPress={(): void => setExpanded(true)} style={({ pressed }) => [
			styles.card,
			compact && styles.compactCard,
			targeted && styles.target,
			pressed && styles.pressed
		]}>
			<View style={[
				styles.head,
				fighter.isSelf && styles.headMirrored,
				large && styles.headWrapped
			]}>
				<FightPortrait fighter={fighter} pet={pet} animation={animation} />
				<FighterName fighter={fighter} alone={large} />
				<FighterCombatStats fighter={fighter} />
			</View>
			<EnergyMeter fighter={fighter} reducedMotion={animation.reducedMotion} />
			<BreathMeter fighter={fighter} />
			{fighter.alteration ? <AlterationBand alteration={fighter.alteration} side={side} /> : null}
		</Pressable>
		{expanded ? <FighterStats fighter={fighter} pet={pet} affection={affection} actions={actions} onClose={(): void => setExpanded(false)} /> : null}
	</View>;
}
