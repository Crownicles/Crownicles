import {
	ReactNode, useState
} from "react";
import {
	Pressable, Text, View
} from "react-native";
import { Info } from "@/src/design/FightIcons";
import {
	FightFighter, FighterAffection
} from "ws-packets/src/objects/Fight";
import { OwnedPet } from "ws-packets/src/objects/OwnedPet";
import { Theme } from "@/src/design/Theme";
import { AppIcons } from "@/src/AppIcons";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	ExpandableList, Fact, QuestionSheet
} from "@/src/design/Sections";
import {
	SectionHeader, StoryNote
} from "@/src/design/Primitives";
import {
	fighterDisplayName, fighterSubtitle, fightActionName
} from "@/src/display/Fight";
import { petShortField } from "@/src/display/PetDisplay";
import { formatNumber } from "@/src/display/Amounts";
import { affectionIcon } from "@/src/display/Affections";
import {
	AFFECTION_PERSPECTIVES, fightAffection
} from "@/src/display/FightAffections";
import { i18n } from "@/src/translations/i18n";
import { useCompactFight } from "@/src/components/FightControls";
import { FightGauge } from "@/src/components/FightGauge";
import { FightAnimation } from "@/src/store/useFightAnimation";
import { FightPortrait } from "@/src/components/FightPortrait";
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
const useStyles = createStyles(colors => ({
	participant: {
		flex: 1, minWidth: 0
	},
	card: {
		borderWidth: 1, borderColor: colors.line, borderRadius: Theme.radius, backgroundColor: colors.paper, padding: Theme.spacing.md, gap: Theme.spacing.sm
	},
	roleRow: {
		flexDirection: "row", alignItems: "center", gap: 6, minHeight: 18
	},
	sideMark: {
		width: 8, height: 8, borderRadius: 4
	},
	role: {
		flex: 1, fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.eyebrow, color: colors.muted, textTransform: "uppercase"
	},
	identity: { alignItems: "center" },
	name: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, lineHeight: 19, color: colors.ink, textAlign: "center"
	},
	classLabel: {
		fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.caption, lineHeight: 16, color: colors.muted, textAlign: "center"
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
		fontFamily: Theme.fonts.regular, fontSize: 11, color: colors.muted
	},
	liveStats: {
		flexDirection: "row", justifyContent: "space-between", paddingTop: Theme.spacing.xs
	},
	liveStat: {
		flexDirection: "row", alignItems: "center", gap: 3, minWidth: 0
	},
	liveValue: {
		fontFamily: Theme.fonts.bold, fontSize: 13, lineHeight: 17, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	breathHead: {
		flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 4, marginBottom: 6
	},
	breathLabel: {
		flexDirection: "row", alignItems: "center", gap: 5
	},
	breathTitle: {
		fontFamily: Theme.fonts.semiBold, fontSize: 12, color: colors.ink
	},
	breathValue: {
		fontFamily: Theme.fonts.bold, fontSize: 12, color: colors.blue, fontVariant: ["tabular-nums"]
	},
	notches: {
		flexDirection: "row", gap: BREATH_NOTCH_GAP, height: 8
	},
	notch: {
		flex: 1, borderRadius: 2, backgroundColor: colors.line
	},
	regen: {
		fontFamily: Theme.fonts.medium, fontSize: 11, lineHeight: 15, color: colors.muted, marginTop: 4
	},
	compactCard: {
		padding: 8, gap: 6
	}
}));

function FighterIdentity({ fighter }: { fighter: FightFighter }): ReactNode {
	const styles = useStyles();
	return <View style={styles.identity}>
		<Text style={styles.name} numberOfLines={1}>{fighterDisplayName(fighter)}</Text>
		<Text style={styles.classLabel} numberOfLines={1}>{fighterSubtitle(fighter)}</Text>
	</View>;
}

/** The breath left against its maximum, one notch per point, and what the next turn gives back. */
function BreathMeter({ fighter }: { fighter: FightFighter }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const {
		breath, maxBreath, breathRegen
	} = fighter.stats;
	const value = i18n.t("app:profile.formats.progress", {
		value: breath, max: maxBreath
	});
	return <View accessibilityRole="progressbar" accessibilityLabel={i18n.t("app:arena.breath")} accessibilityValue={{
		now: breath, max: maxBreath
	}} testID={`fight-stat-breath-${fighter.isSelf ? "self" : "opponent"}`}>
		<View style={styles.breathHead}>
			<View style={styles.breathLabel}><TwemojiIcon emoji={AppIcons.getIcon("unitValues.breath")} size={15} /><Text style={styles.breathTitle}>{i18n.t("app:arena.breath")}</Text></View>
			<Text style={styles.breathValue}>{value}</Text>
		</View>
		<View style={styles.notches}>
			{Array.from({ length: Math.max(maxBreath, 1) }, (_, notch) => <View key={notch} style={[styles.notch, notch < breath && { backgroundColor: colors.blue }]} />)}
		</View>
		<Text style={styles.regen} numberOfLines={1}>{i18n.t("app:battle.breathRegen", { count: breathRegen })}</Text>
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
		<Text style={styles.liveValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{formatNumber(fighter.stats[key])}</Text>
	</View>)}</View>;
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
	return <QuestionSheet
		caption={i18n.t("app:arena.details")}
		title={fighterDisplayName(fighter)}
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
			{fighter.alteration ? <Fact label={i18n.t("app:arena.effects.newAlteration")} value={fightActionName(fighter.alteration)} /> : null}
			{fighter.glory === undefined ? null : <Fact label={i18n.t("app:arena.glory")} value={formatNumber(fighter.glory)} unit="glory" />}
			{pet ? <Fact label={i18n.t("app:arena.pet")} value={petShortField(pet)} /> : null}
		</ExpandableList>
		{affection ? <StoryNote>{fightAffection(affection, AFFECTION_PERSPECTIVES.FIGHTER)}</StoryNote> : null}
		{actions.length > 0 ? <FighterAttacks actions={actions} /> : null}
	</QuestionSheet>;
}

function FighterRole({ fighter }: { fighter: FightFighter }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const { alteration } = fighter;
	const alterationIcon = alteration ? AppIcons.getIconOrNull(`fightActions.${alteration}`) : null;
	return <View style={styles.roleRow}>
		<View style={[styles.sideMark, { backgroundColor: fighter.isSelf ? colors.blue : colors.red }]} />
		<Text style={styles.role} numberOfLines={1}>{i18n.t(fighter.isSelf ? "app:arena.you" : "app:arena.opponent")}</Text>
		{alteration && alterationIcon ? <View accessible accessibilityLabel={fightActionName(alteration)}><TwemojiIcon emoji={alterationIcon} size={15} /></View> : null}
		<Info size={14} color={colors.faint} />
	</View>;
}

export function FightFighterCard({
	fighter, pet, affection, actions, animation
}: FighterCompany & {
	fighter: FightFighter; animation: FightAnimation;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const [expanded, setExpanded] = useState(false);
	const compact = useCompactFight();
	return <View style={styles.participant} testID={`fight-fighter-${fighter.isSelf ? "self" : "opponent"}`}>
		<Pressable accessibilityRole="button" accessibilityLabel={`${i18n.t("app:arena.details")} : ${fighterDisplayName(fighter)}`} onPress={(): void => setExpanded(true)} style={[styles.card, compact && styles.compactCard]}>
			<FighterRole fighter={fighter} />
			<FightPortrait fighter={fighter} pet={pet} animation={animation} />
			<FighterIdentity fighter={fighter} />
			<FightGauge emoji={AppIcons.getIcon("unitValues.energy")} label={i18n.t("app:arena.energy")} value={fighter.stats.power} max={fighter.stats.maxEnergy} color={fighter.isSelf ? colors.green : colors.red} reducedMotion={animation.reducedMotion} />
			<BreathMeter fighter={fighter} />
			<FighterCombatStats fighter={fighter} />
		</Pressable>
		{expanded ? <FighterStats fighter={fighter} pet={pet} affection={affection} actions={actions} onClose={(): void => setExpanded(false)} /> : null}
	</View>;
}
