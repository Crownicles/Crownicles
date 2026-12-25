import { ReactNode } from "react";
import {
	Text, View
} from "react-native";
import {
	CollectionQuestProgress, QuestProgress, StepQuestProgress
} from "ws-packets/src/objects/Quest";
import { AppIcons } from "@/src/AppIcons";
import {
	Note, SectionHeader
} from "@/src/design/Primitives";
import {
	ExpandableEntry, ExpandableList, GaugeBar, useSectionStyles
} from "@/src/design/Sections";
import {
	Story, StoryText
} from "@/src/design/Story";
import { Theme } from "@/src/design/Theme";
import {
	createStyles, useColors
} from "@/src/design/ThemeContext";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { TwemojiText } from "@/src/design/TwemojiText";
import { useExpandedEntry } from "@/src/design/useExpandedEntry";
import {
	isQuestCompleted, questCategoryHint, questCategoryIcon, questCategoryLabel, questCounts, questDescription, questIcon, questName, questStepHint, questStepLabel
} from "@/src/display/Quests";
import { i18n } from "@/src/translations/i18n";

const QUEST_EMBLEM_SIZE = 26;
const STEP_EMBLEM_SIZE = 14;
const STEP_DISC = 28;

const useStyles = createStyles(colors => ({
	progress: {
		flexDirection: "row", alignItems: "center", gap: Theme.spacing.md, marginTop: Theme.spacing.xs
	},
	bar: { flex: 1 },
	count: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.muted, fontVariant: ["tabular-nums"]
	},
	step: {
		flexDirection: "row", gap: Theme.spacing.md
	},
	rail: { alignItems: "center" },
	disc: {
		width: STEP_DISC, height: STEP_DISC, borderRadius: STEP_DISC / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.greenWash
	},
	currentDisc: { backgroundColor: colors.goldWash },
	unknownDisc: {
		borderWidth: 1, borderStyle: "dashed", borderColor: colors.faint, backgroundColor: colors.paper
	},
	line: {
		flex: 1, width: 2, minHeight: Theme.spacing.md, backgroundColor: colors.line
	},
	stepBody: {
		flex: 1, minWidth: 0, minHeight: STEP_DISC, justifyContent: "center", marginBottom: Theme.spacing.lg
	},
	doneLabel: {
		fontFamily: Theme.fonts.medium, fontSize: Theme.fontSize.body, lineHeight: Theme.lineHeight.body, color: colors.muted
	},
	current: {
		gap: Theme.spacing.xs, padding: Theme.spacing.lg, borderWidth: 1, borderColor: colors.gold, borderRadius: Theme.radius, backgroundColor: colors.goldWash
	},
	currentTag: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.caption, color: colors.goldInk
	},
	currentLabel: {
		fontFamily: Theme.fonts.bold, fontSize: Theme.fontSize.sectionHeader, lineHeight: Theme.lineHeight.story, color: colors.ink
	},
	currentHint: {
		marginTop: Theme.spacing.xs, fontFamily: Theme.fonts.regular, fontSize: Theme.fontSize.body, lineHeight: Theme.lineHeight.body, color: colors.ink
	},
	categories: {
		gap: Theme.spacing.xl, marginTop: Theme.spacing.lg
	},
	category: {
		flexDirection: "row", gap: Theme.spacing.md
	},
	categoryBody: {
		flex: 1, minWidth: 0, gap: Theme.spacing.xs
	},
	categoryLabel: {
		fontFamily: Theme.fonts.semiBold, fontSize: Theme.fontSize.rowTitle, lineHeight: Theme.lineHeight.body, color: colors.ink
	}
}));

/** How much is done, as a bar with its count: green once there is nothing left to find. */
function Progress({
	done, total
}: {
	done: number; total: number;
}): ReactNode {
	const styles = useStyles();
	const colors = useColors();
	return <View style={styles.progress}>
		<View style={styles.bar}><GaugeBar ratio={total > 0 ? done / total : 0} color={done >= total ? colors.green : colors.gold} /></View>
		<Text style={styles.count}>{i18n.t("app:profile.formats.progress", {
			value: done, max: total
		})}</Text>
	</View>;
}

/** One stop on the way: its mark on the rail, then what it says. */
function Step({
	icon, kind, last, children
}: {
	icon?: string; kind: "done" | "current" | "unknown"; last: boolean; children: ReactNode;
}): ReactNode {
	const styles = useStyles();
	return <View style={styles.step}>
		<View style={styles.rail}>
			<View style={[
				styles.disc,
				kind === "current" && styles.currentDisc,
				kind === "unknown" && styles.unknownDisc
			]}>{icon ? <TwemojiIcon emoji={icon} size={STEP_EMBLEM_SIZE} /> : null}</View>
			{last ? null : <View style={styles.line} />}
		</View>
		<View style={styles.stepBody}>{children}</View>
	</View>;
}

/** The steps done, then the one to do now with all it takes; how many remain is told without spoiling what they are. */
function QuestSteps({ quest }: { quest: StepQuestProgress }): ReactNode {
	const styles = useStyles();
	const over = isQuestCompleted(quest);
	const remaining = quest.steps.length - quest.stepsDone - 1;
	return <>
		<SectionHeader>{i18n.t("app:quests.steps")}</SectionHeader>
		<View>
			{quest.steps.slice(0, quest.stepsDone).map((step, stepIndex) => <Step key={step} icon={AppIcons.getIcon("quests.stepDone")} kind="done" last={over && stepIndex === quest.stepsDone - 1}>
				<TwemojiText textStyle={styles.doneLabel}>{questStepLabel(quest, stepIndex)}</TwemojiText>
			</Step>)}
			{over
				? null
				: <Step icon={AppIcons.getIcon("quests.stepCurrent")} kind="current" last={remaining <= 0}>
					<View style={styles.current}>
						<Text style={styles.currentTag}>{i18n.t("app:quests.currentStep")}</Text>
						<TwemojiText textStyle={styles.currentLabel}>{questStepLabel(quest, quest.stepsDone)}</TwemojiText>
						<StoryText style={styles.currentHint}>{questStepHint(quest)}</StoryText>
					</View>
				</Step>}
			{remaining > 0
				? <Step kind="unknown" last><Text style={styles.doneLabel}>{i18n.t("app:quests.remaining", { count: remaining })}</Text></Step>
				: null}
		</View>
	</>;
}

/** Where there is still something to find comes first; a category complete only keeps its bar. */
function QuestCategories({ quest }: { quest: CollectionQuestProgress }): ReactNode {
	const styles = useStyles();
	const sectionStyles = useSectionStyles();
	const open = quest.categories.filter(category => category.found < category.total);
	const complete = quest.categories.filter(category => category.found >= category.total);
	return <View style={styles.categories}>{[...open, ...complete].map(category => {
		const hint = questCategoryHint(quest, category);
		return <View key={category.categoryId} style={styles.category}>
			<TwemojiIcon emoji={questCategoryIcon(quest, category)} size={QUEST_EMBLEM_SIZE} />
			<View style={styles.categoryBody}>
				<Text style={styles.categoryLabel}>{questCategoryLabel(quest, category)}</Text>
				<Progress done={category.found} total={category.total} />
				{hint ? <StoryText style={sectionStyles.caption}>{hint}</StoryText> : null}
			</View>
		</View>;
	})}</View>;
}

function questCaption(quest: QuestProgress): string {
	if (isQuestCompleted(quest)) {
		return i18n.t("app:quests.completed");
	}
	return quest.kind === "steps" ? questStepLabel(quest, quest.stepsDone) : i18n.t("app:quests.collection");
}

function QuestCaption({ quest }: { quest: QuestProgress }): ReactNode {
	const sectionStyles = useSectionStyles();
	return <>
		<TwemojiText textStyle={sectionStyles.caption}>{questCaption(quest)}</TwemojiText>
		<Progress {...questCounts(quest)} />
	</>;
}

function QuestList({ quests }: { quests: QuestProgress[] }): ReactNode {
	const {
		isExpanded, toggle
	} = useExpandedEntry<string>();
	return <ExpandableList>{quests.map(quest => <ExpandableEntry
		key={quest.questId}
		emblem={<TwemojiIcon emoji={questIcon(quest)} size={QUEST_EMBLEM_SIZE} />}
		label={questName(quest)}
		caption={<QuestCaption quest={quest} />}
		expanded={isExpanded(quest.questId)}
		onToggle={(): void => toggle(quest.questId)}
		testID={`quest-${quest.questId}`}
	>
		<Story>{questDescription(quest)}</Story>
		{quest.kind === "steps" ? <QuestSteps quest={quest} /> : <QuestCategories quest={quest} />}
	</ExpandableEntry>)}</ExpandableList>;
}

/** The great discoveries of the kingdom: those under way with what they ask for next, then those already told. */
export function Quests({ quests }: { quests: QuestProgress[] }): ReactNode {
	const ongoing = quests.filter(quest => !isQuestCompleted(quest));
	const completed = quests.filter(isQuestCompleted);
	return <>
		<SectionHeader first>{i18n.t("app:quests.ongoing")}</SectionHeader>
		{ongoing.length > 0 ? <QuestList quests={ongoing} /> : <Note>{i18n.t("commands:missions.quests.noOngoingQuest")}</Note>}
		{completed.length > 0
			? <>
				<SectionHeader>{i18n.t("app:quests.done")}</SectionHeader>
				<QuestList quests={completed} />
			</>
			: null}
	</>;
}
