import { ReactNode } from "react";
import { Text } from "react-native";
import {
	CollectionQuestProgress, QuestProgress, StepQuestProgress
} from "ws-packets/src/objects/Quest";
import { AppIcons } from "@/src/AppIcons";
import {
	Note, SectionHeader, StoryNote
} from "@/src/design/Primitives";
import {
	EntryRow, ExpandableEntry, ExpandableList, useSectionStyles
} from "@/src/design/Sections";
import {
	Story, StoryText
} from "@/src/design/Story";
import { TwemojiIcon } from "@/src/design/TwemojiIcon";
import { useExpandedEntry } from "@/src/design/useExpandedEntry";
import {
	isQuestCompleted, questCategoryHint, questCategoryIcon, questCategoryLabel, questCounts, questDescription, questIcon, questName, questStepHint, questStepLabel
} from "@/src/display/Quests";
import { i18n } from "@/src/translations/i18n";

const QUEST_EMBLEM_SIZE = 26;
const STEP_EMBLEM_SIZE = 20;

function Counts({
	done, total
}: {
	done: number; total: number;
}): ReactNode {
	const sectionStyles = useSectionStyles();
	return <Text style={sectionStyles.amount}>{i18n.t("app:profile.formats.progress", {
		value: done, max: total
	})}</Text>;
}

function stepIcon(quest: StepQuestProgress, stepIndex: number): string | null {
	if (stepIndex < quest.stepsDone) {
		return AppIcons.getIconOrNull("quests.stepDone");
	}
	return stepIndex === quest.stepsDone ? AppIcons.getIconOrNull("quests.stepCurrent") : null;
}

/** The steps done and the one to do now; how many remain is told without spoiling what they are. */
function QuestSteps({ quest }: { quest: StepQuestProgress }): ReactNode {
	const known = quest.steps.slice(0, quest.stepsDone + 1);
	return <>
		{isQuestCompleted(quest)
			? null
			: <>
				<SectionHeader>{i18n.t("app:quests.currentStep")}</SectionHeader>
				<StoryNote>{questStepHint(quest)}</StoryNote>
			</>}
		<SectionHeader>{i18n.t("app:quests.steps")}</SectionHeader>
		<ExpandableList>{known.map((step, stepIndex) => {
			const icon = stepIcon(quest, stepIndex);
			return <EntryRow
				key={step}
				{...icon ? { emblem: <TwemojiIcon emoji={icon} size={STEP_EMBLEM_SIZE} /> } : {}}
				title={questStepLabel(quest, stepIndex)}
			/>;
		})}</ExpandableList>
	</>;
}

function QuestCategories({ quest }: { quest: CollectionQuestProgress }): ReactNode {
	const sectionStyles = useSectionStyles();
	return <ExpandableList>{quest.categories.map(category => {
		const hint = questCategoryHint(quest, category);
		return <EntryRow
			key={category.categoryId}
			emblem={<TwemojiIcon emoji={questCategoryIcon(quest, category)} size={QUEST_EMBLEM_SIZE} />}
			title={questCategoryLabel(quest, category)}
			{...hint ? { subtitle: <StoryText style={sectionStyles.caption}>{hint}</StoryText> } : {}}
			end={<Counts done={category.found} total={category.total} />}
		/>;
	})}</ExpandableList>;
}

function questCaption(quest: QuestProgress): string {
	if (isQuestCompleted(quest)) {
		return i18n.t("app:quests.completed");
	}
	return quest.kind === "steps" ? questStepLabel(quest, quest.stepsDone) : i18n.t("app:quests.collection");
}

function QuestList({ quests }: { quests: QuestProgress[] }): ReactNode {
	const {
		isExpanded, toggle
	} = useExpandedEntry<string>();
	return <ExpandableList>{quests.map(quest => <ExpandableEntry
		key={quest.questId}
		emblem={<TwemojiIcon emoji={questIcon(quest)} size={QUEST_EMBLEM_SIZE} />}
		label={questName(quest)}
		caption={questCaption(quest)}
		end={<Counts {...questCounts(quest)} />}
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
