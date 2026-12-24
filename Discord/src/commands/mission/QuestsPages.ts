import {
	ButtonBuilder, ButtonStyle, SectionBuilder, TextDisplayBuilder
} from "discord.js";
import { Language } from "../../../../Lib/src/Language";
import { QuestId } from "../../../../Lib/src/constants/QuestConstants";
import { QuestProgress } from "../../../../Lib/src/types/QuestProgress";
import i18n from "../../translations/i18n";
import { QuestUtils } from "../../utils/QuestUtils";
import { StringUtils } from "../../utils/StringUtils";

/**
 * Page showing the details of a single ongoing quest
 */
export type QuestDetailsPageId = `questDetails_${QuestId}`;

export function getQuestDetailsPageId(questId: QuestId): QuestDetailsPageId {
	return `questDetails_${questId}`;
}

/**
 * Introduction of the quests page, shown above the summary of each ongoing quest
 */
export function getQuestsDescription(ongoingQuests: readonly QuestProgress[], lng: Language): string {
	return StringUtils.joinParagraphs([
		i18n.t("commands:missions.quests.description", { lng }),
		ongoingQuests.length === 0 && i18n.t("commands:missions.quests.noOngoingQuest", { lng })
	]);
}

/**
 * Description of the details page of an ongoing quest: its story, then everything about its progress
 */
export function getQuestDetailsDescription(quest: QuestProgress, lng: Language): string {
	return StringUtils.joinParagraphs([
		QuestUtils.getDescription(quest, lng),
		QuestUtils.formatOngoingQuest(quest, lng)
	]);
}

/**
 * Summary of each ongoing quest, facing the button opening its details page.
 * The details of every quest together would end up exceeding the size of a message
 */
export function buildQuestSections(ongoingQuests: readonly QuestProgress[], customIdPrefix: string, lng: Language): SectionBuilder[] {
	return ongoingQuests.map(quest => new SectionBuilder()
		.addTextDisplayComponents(new TextDisplayBuilder().setContent(QuestUtils.formatQuestSummary(quest, lng)))
		.setButtonAccessory(new ButtonBuilder()
			.setCustomId(`${customIdPrefix}${getQuestDetailsPageId(quest.questId)}`)
			.setLabel(i18n.t("commands:missions.quests.openDetails", { lng }))
			.setStyle(ButtonStyle.Secondary)));
}
