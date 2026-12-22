import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	ARENA_VETERAN_DUEL_OUTCOMES, ARENA_VETERAN_INTERACTIONS, ArenaVeteranInteraction, SmallEventArenaVeteranDuelPacket, SmallEventArenaVeteranPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventArenaVeteranPacket";
import {
	VeilQuestStepId, VeilTalismanConstants
} from "../../../../../Lib/src/constants/VeilTalismanConstants";
import { QUEST_IDS } from "../../../../../Lib/src/constants/QuestConstants";
import { Language } from "../../../../../Lib/src/Language";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesInteraction } from "../../../messages/CrowniclesInteraction";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import i18n from "../../../translations/i18n";
import { MessagesUtils } from "../../../utils/MessagesUtils";
import { QuestUtils } from "../../../utils/QuestUtils";
import { getRandomSmallEventText } from "../../../utils/SmallEventUtils";
import { StringUtils } from "../../../utils/StringUtils";

function getCommandInteraction(context: PacketContext): CrowniclesInteraction | null {
	return context.discord ? DiscordCache.getInteraction(context.discord.interaction) : null;
}

type StoryBuilder = (packet: SmallEventArenaVeteranPacket, lng: Language) => string;

function getStepLabel(stepId: VeilQuestStepId, lng: Language): string {
	return i18n.t(`commands:missions.quests.list.${QUEST_IDS.VEIL_TALISMAN}.steps.${stepId}.label`, { lng });
}

function buildRandomStory(key: string): StoryBuilder {
	return ({ sceneries }, lng) => getRandomSmallEventText(`smallEvents:arenaVeteran.${key}`, lng, sceneries, {
		energyPercent: VeilTalismanConstants.DUEL_MINIMAL_ENERGY_PERCENT
	});
}

const STORY_BUILDERS: Record<ArenaVeteranInteraction, StoryBuilder> = {
	[ARENA_VETERAN_INTERACTIONS.INTRO]: ({ introNumber = 1 }, lng) => i18n.tArray("smallEvents:arenaVeteran.intro", { lng })[introNumber - 1],
	[ARENA_VETERAN_INTERACTIONS.LEVEL_TOO_LOW]: ({
		levelTooLow, sceneries
	}, lng) => getRandomSmallEventText("smallEvents:arenaVeteran.levelTooLow", lng, sceneries, {
		requiredLevel: VeilTalismanConstants.MIN_LEVEL,
		playerLevel: levelTooLow?.playerLevel,
		count: levelTooLow?.tokens ?? 0
	}),
	[ARENA_VETERAN_INTERACTIONS.STEP_ENTRUSTED]: ({
		stepId, objectives
	}, lng) => StringUtils.joinParagraphs([
		i18n.t(`smallEvents:arenaVeteran.steps.${stepId}`, {
			lng, price: VeilTalismanConstants.SETTING_PRICE
		}),
		QuestUtils.formatObjectives(objectives, lng)
	]),
	[ARENA_VETERAN_INTERACTIONS.REMINDER]: ({
		stepId, objectives, sceneries
	}, lng) => StringUtils.joinParagraphs([
		getRandomSmallEventText("smallEvents:arenaVeteran.reminder", lng, sceneries),
		StringUtils.joinLines([
			stepId && i18n.t("smallEvents:arenaVeteran.reminderTask", {
				lng, task: getStepLabel(stepId, lng)
			}),
			stepId && i18n.t(`smallEvents:arenaVeteran.reminderReasons.${stepId}`, { lng }),
			QuestUtils.formatObjectives(objectives, lng)
		])
	]),
	[ARENA_VETERAN_INTERACTIONS.DUEL_FEAR]: buildRandomStory("duelFear"),
	[ARENA_VETERAN_INTERACTIONS.DUEL_EXHAUSTED]: buildRandomStory("duelExhausted"),
	[ARENA_VETERAN_INTERACTIONS.ADVICE]: buildRandomStory("advice")
};

export default class ArenaVeteranSmallEventHandler {
	@packetHandler(SmallEventArenaVeteranPacket)
	async smallEventArenaVeteran(context: PacketContext, packet: SmallEventArenaVeteranPacket): Promise<void> {
		const interaction = getCommandInteraction(context);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		await interaction.editReply({
			embeds: [new CrowniclesSmallEventEmbed(VeilTalismanConstants.SMALL_EVENT_NAME, STORY_BUILDERS[packet.interaction](packet, lng), interaction.user, lng)]
		});
	}

	@packetHandler(SmallEventArenaVeteranDuelPacket)
	async smallEventArenaVeteranDuel(context: PacketContext, packet: SmallEventArenaVeteranDuelPacket): Promise<void> {
		const interaction = getCommandInteraction(context);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		const message = {
			embeds: [
				new CrowniclesSmallEventEmbed(
					VeilTalismanConstants.SMALL_EVENT_NAME,
					StringUtils.getRandomTranslation(`smallEvents:arenaVeteran.duel.${packet.outcome}`, lng),
					interaction.user,
					lng
				)
			]
		};

		// The end of the fight follows its last message, while a refusal answers the click on the offer, if any
		if (packet.outcome !== ARENA_VETERAN_DUEL_OUTCOMES.REFUSED) {
			await interaction.channel.send(message);
			return;
		}
		if (context.discord?.buttonInteraction) {
			await MessagesUtils.editClickReply(context, message);
			return;
		}
		await interaction.followUp(message);
	}
}
