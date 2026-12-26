import { ReactNode } from "react";
import {
	Text, View
} from "react-native";
import { Swords } from "@/src/design/FightIcons";
import { ReactionCollectorCreation } from "ws-packets/src/fromServer/common/ReactionCollectorCreation";
import {
	FIGHT_DATA_KINDS, GENERIC_REACTION_KINDS, ReactionCollectorData
} from "ws-packets/src/fromServer/collectors";
import {
	Button, ButtonRow, Note, StoryNote
} from "@/src/design/Primitives";
import {
	ExpandableList, Fact, QuestionSheet
} from "@/src/design/Sections";
import { Theme } from "@/src/design/Theme";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { AppIcons } from "@/src/AppIcons";
import { FightGauge } from "@/src/components/FightGauge";
import { useCollectorAnswer } from "@/src/collectors/useCollectorAnswer";
import { expeditionPetLabel } from "@/src/display/PetExpedition";
import {
	formatGlory, formatNumber
} from "@/src/display/Amounts";
import {
	AFFECTION_PERSPECTIVES, fightAffection
} from "@/src/display/FightAffections";
import { i18n } from "@/src/translations/i18n";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";

const useStyles = createStyles(colors => ({
	preparation: {
		alignItems: "center", gap: 9, paddingVertical: 10
	},
	preparationName: {
		fontFamily: Theme.fonts.bold, fontSize: 17, color: colors.ink
	},
	preparationStats: {
		flexDirection: "row", justifyContent: "space-around", paddingVertical: 18, borderBottomWidth: 1, borderColor: colors.line, marginBottom: 12
	},
	preparationStat: {
		alignItems: "center", gap: 6
	},
	statValue: {
		fontFamily: Theme.fonts.bold, fontSize: 17, color: colors.ink
	},
	statLabel: {
		fontFamily: Theme.fonts.medium, fontSize: 10, color: colors.muted
	}
}));

type ConfirmData = Extract<ReactionCollectorData, { type: typeof FIGHT_DATA_KINDS.CONFIRM }>["data"];
type ConfirmStats = ConfirmData["playerStats"];

const COMPARED_STATS = [
	"attack",
	"defense",
	"speed"
] as const;

function ClassBanner({ classId }: { classId: ConfirmStats["classId"] }): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	const classIcon = AppIcons.getIconOrNull(`classes.${classId}`);
	return <View style={styles.preparation}>
		{classIcon ? <TwemojiIcon emoji={classIcon} size={44} /> : <Swords size={36} color={colors.muted} />}
		<Text style={styles.preparationName}>{i18n.t(`models:classes.${classId}`)}</Text>
	</View>;
}

function FighterStats({ stats }: { stats: ConfirmStats }): ReactNode {
	const styles = useStyles();
	return <View style={styles.preparationStats}>{COMPARED_STATS.map(key => <View key={key} style={styles.preparationStat}>
		<TwemojiIcon emoji={AppIcons.getIcon(`unitValues.${key}`)} size={18} />
		<Text style={styles.statValue}>{formatNumber(stats[key])}</Text>
		<Text style={styles.statLabel}>{i18n.t(`app:arena.stats.${key}`)}</Text>
	</View>)}</View>;
}

/** What weighs on the fight before it starts: the pet that may be away, and the affection of the player. */
function FightStakes({
	playerStats, affection
}: ConfirmData): ReactNode {
	const { pet } = playerStats;
	return <>
		<ExpandableList>
			<Fact label={i18n.t("app:arena.glory")} value={formatGlory(playerStats.fightRanking.glory)} />
			{pet ? <Fact label={i18n.t("app:arena.pet")} value={expeditionPetLabel(pet)} struck={pet.isOnExpedition} /> : null}
		</ExpandableList>
		<Note>{i18n.t("app:arena.stakes")}</Note>
		{pet?.isOnExpedition ? <Note>{i18n.t("app:pet.powers.expedition")}</Note> : null}
		{affection ? <StoryNote>{i18n.t("commands:fight.affectionWarning", { affection: fightAffection(affection, AFFECTION_PERSPECTIVES.SELF) })}</StoryNote> : null}
	</>;
}

export function FightConfirmCollector({
	collector, onChoose, submitting
}: {
	collector: ReactionCollectorCreation; onChoose: (index: number) => void; submitting: boolean;
}): ReactNode {
	const colors = useColors();
	const {
		answer, locked
	} = useCollectorAnswer(collector, onChoose, submitting);
	if (collector.data.type !== FIGHT_DATA_KINDS.CONFIRM) {
		return null;
	}
	const stats = collector.data.data.playerStats;
	const accept = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.ACCEPT);
	const refuse = collector.reactions.findIndex(reaction => reaction.type === GENERIC_REACTION_KINDS.REFUSE);
	return <QuestionSheet
		caption={i18n.t("app:arena.eyebrow")}
		title={i18n.t("app:arena.confirm")}
		onClose={(): void => answer(refuse)}
	>
		<ClassBanner classId={stats.classId} />
		<FightGauge emoji={AppIcons.getIcon("unitValues.energy")} label={i18n.t("app:arena.energy")} value={stats.energy.value} max={stats.energy.max} color={colors.green} reducedMotion />
		<FighterStats stats={stats} />
		<FightStakes {...collector.data.data} />
		<ButtonRow>
			<Button variant="primary" icon={Swords} disabled={locked || accept < 0} onPress={(): void => answer(accept)}>{i18n.t("app:arena.launch")}</Button>
			<Button disabled={locked || refuse < 0} onPress={(): void => answer(refuse)}>{i18n.t("app:collector.refuse")}</Button>
		</ButtonRow>
	</QuestionSheet>;
}
