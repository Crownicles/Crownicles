import {
	ActionRowBuilder, ButtonBuilder, ButtonStyle
} from "discord.js";
import { Language } from "../../../../Lib/src/Language";
import { QuestId } from "../../../../Lib/src/constants/QuestConstants";
import { QuestProgress } from "../../../../Lib/src/types/QuestProgress";
import i18n from "../../translations/i18n";
import { DiscordConstants } from "../../DiscordConstants";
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
 * Description of the quests page: a summary of each ongoing quest, whose details are on their own page.
 * The details of every quest together would end up exceeding the size of an embed
 */
export function getQuestsDescription(ongoingQuests: readonly QuestProgress[], lng: Language): string {
	return StringUtils.joinParagraphs([
		i18n.t("commands:missions.quests.description", { lng }),
		...ongoingQuests.length > 0
			? [
				...ongoingQuests.map(quest => QuestUtils.formatQuestSummary(quest, lng)),
				i18n.t("commands:missions.quests.detailsTip", { lng })
			]
			: [i18n.t("commands:missions.quests.noOngoingQuest", { lng })]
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
 * Buttons opening the details of each ongoing quest, showing the icon of the quest
 */
export function buildQuestDetailsRows(ongoingQuests: readonly QuestProgress[], customIdPrefix: string, lng: Language): ActionRowBuilder<ButtonBuilder>[] {
	const buttons = ongoingQuests.map(quest => new ButtonBuilder()
		.setCustomId(`${customIdPrefix}${getQuestDetailsPageId(quest.questId)}`)
		.setEmoji(QuestUtils.getIconAndName(quest, lng).icon)
		.setStyle(ButtonStyle.Secondary));
	const rows: ActionRowBuilder<ButtonBuilder>[] = [];
	for (let i = 0; i < buttons.length; i += DiscordConstants.MAX_BUTTONS_PER_ROW) {
		rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons.slice(i, i + DiscordConstants.MAX_BUTTONS_PER_ROW)));
	}
	return rows;
}
