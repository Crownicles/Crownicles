import {
	QuestProgress, QuestStepObjective
} from "ws-packets/src/objects/Quest";
import { plainStory } from "@/src/display/Markdown";
import { joinLines } from "@/src/display/Paragraphs";
import { i18n } from "@/src/translations/i18n";

const QUESTS = "commands:missions.quests";

type StepQuest = Extract<QuestProgress, { kind: "steps" }>;
type CollectionQuest = Extract<QuestProgress, { kind: "collection" }>;
type QuestCategory = CollectionQuest["categories"][number];

function questKey(quest: QuestProgress): string {
	return `${QUESTS}.list.${quest.questId}`;
}

export function questIcon(quest: QuestProgress): string {
	return i18n.t(`${questKey(quest)}.icon`);
}

export function questName(quest: QuestProgress): string {
	return i18n.t(`${questKey(quest)}.name`);
}

export function questDescription(quest: QuestProgress): string {
	return i18n.t(`${questKey(quest)}.description`);
}

export function questCounts(quest: QuestProgress): {
	done: number; total: number;
} {
	return quest.kind === "steps"
		? {
			done: quest.stepsDone, total: quest.steps.length
		}
		: {
			done: quest.found, total: quest.total
		};
}

export function isQuestCompleted(quest: QuestProgress): boolean {
	const {
		done, total
	} = questCounts(quest);
	return done >= total;
}

/** A row title or a caption, already set in its own weight: the emphasis of what it names is dropped, not shown as marks. */
export function questStepLabel(quest: StepQuest, stepIndex: number): string {
	return plainStory(i18n.t(`${questKey(quest)}.steps.${quest.steps[stepIndex]}.label`, quest.hintValues));
}

/** How far the player is in the current step: a line for each material to gather, or for what the step counts. */
export function questObjectives(objectives: readonly QuestStepObjective[] | undefined): string | null {
	return objectives?.length
		? joinLines(objectives.map(objective => i18n.t(`${QUESTS}.objectives.${objective.materialId === undefined ? "count" : "material"}`, { ...objective })))
		: null;
}

/** What the step the player is at asks for, and how far they are; nothing once the quest is over. */
export function questStepHint(quest: StepQuest): string {
	return joinLines([
		i18n.t(`${questKey(quest)}.steps.${quest.steps[quest.stepsDone]}.hint`, quest.hintValues),
		questObjectives(quest.currentStepObjectives)
	]);
}

export function questCategoryIcon(quest: CollectionQuest, category: QuestCategory): string {
	return i18n.t(`${questKey(quest)}.categories.${category.categoryId}.icon`);
}

export function questCategoryLabel(quest: CollectionQuest, category: QuestCategory): string {
	return i18n.t(`${questKey(quest)}.categories.${category.categoryId}.label`);
}

/** Where to find the next items of a category, and what it takes when that depends on the player; nothing once it is complete. */
export function questCategoryHint(quest: CollectionQuest, category: QuestCategory): string | null {
	if (category.found >= category.total) {
		return null;
	}
	const key = `${questKey(quest)}.categories.${category.categoryId}`;
	return joinLines([i18n.t(`${key}.hint`), category.nextRequirement !== undefined && i18n.t(`${key}.next`, { next: category.nextRequirement })]);
}
