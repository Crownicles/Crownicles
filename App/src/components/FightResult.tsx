import {
	ReactNode, useEffect
} from "react";
import {
	Text, useWindowDimensions, View
} from "react-native";
import { Image } from "expo-image";
import {
	FightEnd, FightReward, MonsterReward
} from "ws-packets/src/objects/Fight";
import herald from "@/assets/images/fight/verdicts/herald.webp";
import kingThrone from "@/assets/images/fight/verdicts/king-throne.webp";
import soldier from "@/assets/images/fight/verdicts/soldier.webp";
import {
	Note, StoryNote
} from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import { Sounds } from "@/src/audio/Sounds";
import {
	AMOUNT_UNITS, formatMoney, formatNumber
} from "@/src/display/Amounts";
import { UnitIcon } from "@/src/components/UnitIcon";
import {
	useBattleInset, useCompactFight
} from "@/src/components/FightControls";
import {
	energyColor, gaugeRatio
} from "@/src/components/FightGauge";
import { leagueName } from "@/src/display/Leagues";
import { fighterName } from "@/src/display/Fight";
import { joinFacts } from "@/src/display/Facts";
import { i18n } from "@/src/translations/i18n";
import {
	Card, Effect, GaugeBar
} from "@/src/design/Sections";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import {
	splitLeadingEmoji, TwemojiText
} from "@/src/design/TwemojiText";
import {
	amountEffect, gainEffect, infoEffect, moneyEffects, presentEffects, signedAmount
} from "@/src/display/OutcomeEffects";
import { materialName } from "@/src/display/Resources";
import { petShortField } from "@/src/display/PetDisplay";
import { randomTranslation } from "@/src/translations/RandomTranslation";
import { usePlayerPseudo } from "@/src/collectors/EventOutcomeScreen";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const EFFECT_ICON_SIZE = 20;
const ENERGY_ICON_SIZE = 14;

/** The drawing stands on the line that closes the heading; a short screen leaves more room to the rewards. */
const FIGURE_HEIGHT = {
	ROOMY: 212, COMPACT: 156
} as const;

/** Past this text size, the words no longer fit beside the drawing: they go under it. */
const STACKED_FONT_SCALE = 1.35;

/** A verdict is one word, drawn smaller rather than cut in the languages where it is long. */
const SMALLEST_VERDICT_SCALE = 0.5;

const useStyles = createStyles(colors => ({
	heading: {
		flexDirection: "row", alignItems: "flex-end", gap: Theme.spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: Theme.spacing.lg
	},
	headingStacked: {
		flexDirection: "column-reverse", alignItems: "stretch", gap: Theme.spacing.md
	},
	words: {
		flex: 1, minWidth: 0, gap: Theme.spacing.xs, paddingBottom: Theme.spacing.xl
	},
	wordsStacked: { flex: 0 },
	eyebrow: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	verdict: {
		fontFamily: Theme.fonts.extraBold, fontSize: 34, letterSpacing: -1, color: colors.ink
	},
	summary: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.bodySmall, lineHeight: Theme.lineHeight.bodySmall, color: colors.muted
	},
	figure: { flexShrink: 0 },
	figureStacked: { alignSelf: "flex-end" },
	rows: { paddingHorizontal: Theme.spacing.lg },
	row: {
		minHeight: 48, flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, paddingVertical: Theme.spacing.sm
	},
	rowSeparated: {
		borderTopWidth: 1, borderTopColor: colors.line
	},
	rowName: {
		flex: 1, minWidth: 0
	},
	rowLabel: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	rowDetail: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted
	},
	rowValue: {
		flexShrink: 1, textAlign: "right", fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, fontVariant: ["tabular-nums"]
	},
	gain: { color: colors.greenInk },
	loss: { color: colors.redInk },
	neutral: { color: colors.ink },
	fighters: {
		gap: Theme.spacing.lg, padding: Theme.spacing.lg
	},
	fighter: { gap: Theme.spacing.sm },
	fighterLine: {
		flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: Theme.spacing.md
	},
	fighterEnergy: {
		flexDirection: "row", alignItems: "center", gap: 4
	},
	fighterEnergyText: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, lineHeight: Theme.lineHeight.rowSubtitle, color: colors.muted, fontVariant: ["tabular-nums"]
	}
}));

type FightRanking = NonNullable<FightReward["player1"]>;

function ResultRow({
	effect, separated
}: {
	effect: Effect; separated: boolean;
}): ReactNode {
	const styles = useStyles();

	// A material brings its own emoji at the head of its name.
	const {
		emoji: ownEmoji, text
	} = splitLeadingEmoji(effect.label);
	const emoji = effect.emoji ?? ownEmoji;
	return <View style={[styles.row, separated && styles.rowSeparated]}>
		{effect.unit ? <UnitIcon unit={effect.unit} size={EFFECT_ICON_SIZE} /> : null}
		{emoji && !effect.unit ? <TwemojiIcon emoji={emoji} size={EFFECT_ICON_SIZE} /> : null}
		<View style={styles.rowName}>
			<TwemojiText textStyle={styles.rowLabel}>{text}</TwemojiText>
			{effect.detail ? <TwemojiText textStyle={styles.rowDetail}>{effect.detail}</TwemojiText> : null}
		</View>
		<Text style={[styles.rowValue, styles[effect.tone]]}>{effect.value}</Text>
	</View>;
}

function ResultRows({ effects }: { effects: Effect[] }): ReactNode {
	const styles = useStyles();
	return effects.length > 0
		? <Card><View style={styles.rows}>{effects.map((effect, index) => <ResultRow key={effect.label} effect={effect} separated={index > 0} />)}</View></Card>
		: null;
}

/** A counter of the fight, told even when it did not move. */
function counterEffect(label: string, amount: number, unit: string): Effect {
	return amountEffect(label, amount, { gain: unit }) ?? infoEffect(label, signedAmount(amount), { unit });
}

function ownRanking(reward: FightReward): FightRanking | undefined {
	return reward.player1?.isSelf ? reward.player1 : reward.player2;
}

function gloryEffect(ranking: FightRanking): Effect {
	return {
		...counterEffect(i18n.t("app:arena.glory"), ranking.newGlory - ranking.oldGlory, AMOUNT_UNITS.GLORY),
		detail: joinFacts([
			i18n.t("app:arena.gloryChange", {
				before: formatNumber(ranking.oldGlory), after: formatNumber(ranking.newGlory)
			}),
			leagueName(ranking.newLeagueId)
		])
	};
}

/** A fight against a king guard carries no ranking: no glory was at stake. */
function FightRewards({ reward }: { reward: FightReward }): ReactNode {
	const ranking = ownRanking(reward);
	return <>
		<ResultRows effects={[
			...ranking ? [gloryEffect(ranking)] : [],
			counterEffect(i18n.t("app:profile.fields.money"), reward.money, AMOUNT_UNITS.MONEY),
			counterEffect(i18n.t("app:profile.fields.score"), reward.points, "score")
		]} />
		{ranking ? null : <Note>{i18n.t("app:arena.kingGuardNoGlory")}</Note>}
		{reward.moneyBlessingBonus ? <StoryNote>{i18n.t("app:inventoryActions.blessingBonus", { bonus: formatMoney(reward.moneyBlessingBonus) })}</StoryNote> : null}
		{reward.petLoveChange ? <Note>{i18n.t("app:arena.petLove", { count: reward.petLoveChange.loveChange })}</Note> : null}
	</>;
}

function monsterRewardEffects(reward: MonsterReward): ReturnType<typeof presentEffects> {
	return presentEffects([
		...moneyEffects(i18n.t("app:profile.fields.money"), reward.money, reward.moneyBlessingBonus),
		amountEffect(i18n.t("app:battle.monsterReward.experience"), reward.experience, { gain: "xp" }),
		amountEffect(i18n.t("app:battle.monsterReward.guildXp"), reward.guildXp, { gain: "xp" }),
		amountEffect(i18n.t("app:battle.monsterReward.guildPoints"), reward.guildPoints, { gain: "guildPoint" }),
		...(reward.materialLoot ?? []).map(material => gainEffect(materialName(material.materialId), `+${formatNumber(material.quantity)}`)),
		reward.discoveredRecipe ? gainEffect(i18n.t("app:adventure.witch.fields.recipe"), i18n.t("models:cooking.recipeDisplay", reward.discoveredRecipe)) : null
	]);
}

type PetReaction = NonNullable<MonsterReward["petReaction"]>;

function PetReactionNote({ reaction }: { reaction: PetReaction }): ReactNode {
	const pseudo = usePlayerPseudo();
	return <Note>{randomTranslation(`commands:fight.petReactions.${reaction.reactionType}`, {
		player: pseudo,
		pet: petShortField({
			typeId: reaction.petId, sex: reaction.petSex === "f" ? "f" : "m", ...reaction.petNickname ? { nickname: reaction.petNickname } : {}
		})
	})}</Note>;
}

/** What the island boss left behind, as Discord lists it in its reward embed. */
function MonsterRewards({ reward }: { reward: MonsterReward }): ReactNode {
	return <>
		<ResultRows effects={monsterRewardEffects(reward)} />
		{reward.petReaction ? <PetReactionNote reaction={reward.petReaction} /> : null}
	</>;
}

type Verdict = "victory" | "draw" | "defeat";

/** The outcome, from the player's side. */
function verdictOf(result: FightEnd): Verdict {
	if (result.draw) {
		return "draw";
	}
	return result.winner.isSelf ? "victory" : "defeat";
}

const FIGURES: Record<Verdict, {
	image: number; ratio: number;
}> = {
	victory: {
		image: herald, ratio: 305 / 520
	},
	draw: {
		image: soldier, ratio: 301 / 520
	},
	defeat: {
		image: kingThrone, ratio: 443 / 520
	}
};

function summaryOf(result: FightEnd, verdict: Verdict): string {
	if (verdict === "defeat" && result.outOfTime) {
		return i18n.t("app:battle.summary.outOfTime");
	}
	return i18n.t(`app:battle.summary.${verdict}`, {
		opponent: fighterName(result.winner.isSelf ? result.loser : result.winner), count: result.turns
	});
}

function ResultHeading({ result }: { result: FightEnd }): ReactNode {
	const styles = useStyles();
	const compact = useCompactFight();
	const inset = useBattleInset();
	const stacked = useWindowDimensions().fontScale >= STACKED_FONT_SCALE;
	const verdict = verdictOf(result);
	const {
		image, ratio
	} = FIGURES[verdict];
	const height = compact || stacked ? FIGURE_HEIGHT.COMPACT : FIGURE_HEIGHT.ROOMY;
	useEffect(() => Sounds.play(verdict), [verdict]);
	return <View testID="fight-result-heading" style={[
		styles.heading,
		stacked && styles.headingStacked,
		{
			marginHorizontal: -inset, paddingHorizontal: inset
		}
	]}>
		<View style={[styles.words, stacked && styles.wordsStacked]}>
			<Text style={styles.eyebrow}>{i18n.t("app:battle.finished")}</Text>
			<Text accessibilityRole="header" style={styles.verdict} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={SMALLEST_VERDICT_SCALE}>{i18n.t(`app:arena.${verdict}`)}</Text>
			<Text style={styles.summary}>{summaryOf(result, verdict)}</Text>
		</View>
		<Image
			testID={`fight-verdict-${verdict}`}
			source={image}
			contentFit="contain"
			contentPosition="bottom"
			accessible={false}
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
			style={[
				styles.figure,
				stacked && styles.figureStacked,
				{
					height, width: height * ratio
				}
			]}
		/>
	</View>;
}

/** What each fighter has left, on the scale of colours the fight used. */
function FinalEnergies({ result }: { result: FightEnd }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const fighters = result.winner.isSelf ? [result.winner, result.loser] : [result.loser, result.winner];
	return <Card><View style={styles.fighters}>{fighters.map(fighter => {
		const ratio = gaugeRatio(fighter.finalEnergy, fighter.maxEnergy);
		return <View key={fighter.isSelf ? "self" : "opponent"} style={styles.fighter}>
			<View style={styles.fighterLine}>
				<Text style={styles.rowLabel}>{fighterName(fighter)}</Text>
				<View style={styles.fighterEnergy}>
					<UnitIcon unit="energy" size={ENERGY_ICON_SIZE} />
					<Text style={styles.fighterEnergyText}>{i18n.t("app:profile.formats.progress", {
						value: fighter.finalEnergy, max: fighter.maxEnergy
					})}</Text>
				</View>
			</View>
			<GaugeBar ratio={ratio} color={colors[energyColor(ratio)]} />
		</View>;
	})}</View></Card>;
}

export function FightResult({
	result, reward, monsterReward, friendly
}: {
	result: FightEnd; reward: FightReward | null; monsterReward: MonsterReward | null; friendly: boolean;
}): ReactNode {
	return <>
		<ResultHeading result={result} />
		{reward ? <FightRewards reward={reward} /> : null}
		{friendly ? <Note>{i18n.t("app:arena.friendlyNoConsequence")}</Note> : null}
		{monsterReward ? <MonsterRewards reward={monsterReward} /> : null}
		<FinalEnergies result={result} />
	</>;
}
