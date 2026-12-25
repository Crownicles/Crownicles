import {
	ReactNode, useEffect
} from "react";
import {
	Text, View
} from "react-native";
import {
	Trophy, Swords
} from "@/src/design/FightIcons";
import {
	FightEnd, FightReward, MonsterReward
} from "ws-packets/src/objects/Fight";
import {
	Note, StoryNote
} from "@/src/design/Primitives";
import { Theme } from "@/src/design/Theme";
import {
	Sound, Sounds
} from "@/src/audio/Sounds";
import {
	AMOUNT_UNITS, formatGlory, formatMoney, formatNumber, formatSignedNumber
} from "@/src/display/Amounts";
import { UnitIcon } from "@/src/components/UnitIcon";
import { leagueName } from "@/src/display/Leagues";
import { fighterName } from "@/src/display/Fight";
import { i18n } from "@/src/translations/i18n";
import {
	Effects, ExpandableList, Fact
} from "@/src/design/Sections";
import {
	amountEffect, gainEffect, moneyEffects, presentEffects
} from "@/src/display/OutcomeEffects";
import { materialName } from "@/src/display/Resources";
import { petShortField } from "@/src/display/PetDisplay";
import { randomTranslation } from "@/src/translations/RandomTranslation";
import { usePlayerPseudo } from "@/src/collectors/EventOutcomeScreen";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const REWARD_ICON_SIZE = 24;

const useStyles = createStyles(colors => ({
	result: {
		alignItems: "center", paddingTop: 20, paddingBottom: 24, gap: 10
	},
	emblem: {
		width: 80, height: 80, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, borderRadius: 22, marginBottom: 4
	},
	resultTitle: {
		fontFamily: Theme.fonts.extraBold, fontSize: 30, lineHeight: 36, color: colors.ink, textAlign: "center"
	},
	resultSubtitle: {
		fontFamily: Theme.fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted, textAlign: "center"
	},
	rewards: {
		flexDirection: "row", borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line, paddingVertical: 20, marginBottom: 18
	},
	reward: {
		flex: 1, minWidth: 0, alignItems: "center", gap: 7, paddingHorizontal: 4
	},
	rewardValue: {
		fontFamily: Theme.fonts.extraBold, fontSize: 22, color: colors.ink, fontVariant: ["tabular-nums"]
	},
	rewardLabel: {
		fontFamily: Theme.fonts.medium, fontSize: 11, color: colors.muted
	},
	resultDetails: { gap: 10 }
}));

type FightRanking = NonNullable<FightReward["player1"]>;

/** What the fight changed for the player, with the emoji that amount has everywhere else. */
function Reward({
	unit, label, amount, color
}: {
	unit: string; label: string; amount: number; color?: string;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.reward}>
		<UnitIcon unit={unit} size={REWARD_ICON_SIZE} />
		<Text style={[styles.rewardValue, color ? { color } : undefined]}>{formatSignedNumber(amount)}</Text>
		<Text style={styles.rewardLabel}>{label}</Text>
	</View>;
}

function GloryReward({ ranking }: { ranking: FightRanking }): ReactNode {
	const colors = useColors();
	const change = ranking.newGlory - ranking.oldGlory;
	return <Reward
		unit={AMOUNT_UNITS.GLORY}
		label={i18n.t("app:arena.glory")}
		amount={change}
		{...change === 0 ? {} : { color: change < 0 ? colors.redInk : colors.greenInk }}
	/>;
}

function ownRanking(reward: FightReward | null): FightRanking | undefined {
	return reward?.player1?.isSelf ? reward.player1 : reward?.player2;
}

function GloryDetails({ ranking }: { ranking: FightRanking }): ReactNode {
	return <>
		<Fact label={i18n.t("app:arena.glory")} value={i18n.t("app:arena.gloryChange", {
			before: ranking.oldGlory, after: formatGlory(ranking.newGlory)
		})} />
		<Fact label={i18n.t("app:arena.league")} value={leagueName(ranking.newLeagueId)} />
	</>;
}

/** A fight against a king guard carries no ranking: no glory was at stake. */
function FightRewards({ reward }: { reward: FightReward }): ReactNode {
	const styles = useStyles();
	const ranking = ownRanking(reward);
	return <>
		<View style={styles.rewards}>
			{ranking ? <GloryReward ranking={ranking} /> : null}
			<Reward unit={AMOUNT_UNITS.MONEY} label={i18n.t("app:profile.fields.money")} amount={reward.money} />
			<Reward unit="score" label={i18n.t("app:profile.fields.score")} amount={reward.points} />
		</View>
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
	const styles = useStyles();
	return <View style={styles.resultDetails}>
		<Effects items={monsterRewardEffects(reward)} />
		{reward.petReaction ? <PetReactionNote reaction={reward.petReaction} /> : null}
	</View>;
}

/** The verdict, from the player's side. */
function resultTitleKey(result: FightEnd): string {
	if (result.draw) {
		return "app:arena.draw";
	}
	return result.winner.isSelf ? "app:arena.victory" : "app:arena.defeat";
}

function verdictSound(result: FightEnd): Sound {
	if (result.draw) {
		return "draw";
	}
	return result.winner.isSelf ? "victory" : "defeat";
}

function ResultBanner({ result }: { result: FightEnd }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const opponent = result.winner.isSelf ? result.loser : result.winner;
	const won = !result.draw && result.winner.isSelf;
	const verdict = verdictSound(result);
	useEffect(() => Sounds.play(verdict), [verdict]);
	return <View style={styles.result}>
		<View style={styles.emblem}>{won ? <Trophy size={43} color={colors.gold} /> : <Swords size={43} color={colors.muted} />}</View>
		<Text style={styles.resultTitle}>{i18n.t(resultTitleKey(result))}</Text>
		<Text style={styles.resultSubtitle}>{i18n.t("app:battle.finishedAgainst", {
			opponent: fighterName(opponent), turns: i18n.t("app:archivist.turns", { count: result.turns })
		})}</Text>
	</View>;
}

export function FightResult({
	result, reward, monsterReward, friendly
}: {
	result: FightEnd; reward: FightReward | null; monsterReward: MonsterReward | null; friendly: boolean;
}): ReactNode {
	const ranking = ownRanking(reward);
	return <>
		<ResultBanner result={result} />
		{reward ? <FightRewards reward={reward} /> : null}
		{friendly ? <Note>{i18n.t("app:arena.friendlyNoConsequence")}</Note> : null}
		{monsterReward ? <MonsterRewards reward={monsterReward} /> : null}
		<ExpandableList>
			{ranking ? <GloryDetails ranking={ranking} /> : null}
			{[result.winner, result.loser].map(fighter => <Fact key={fighter.isSelf ? "self" : "opponent"} label={fighterName(fighter)} value={i18n.t("app:profile.formats.progress", {
				value: fighter.finalEnergy, max: fighter.maxEnergy
			})} unit="energy" />)}
		</ExpandableList>
	</>;
}
