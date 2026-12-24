import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import i18n from "../../translations/i18n";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import { DiscordCache } from "../../bot/DiscordCache";
import { CrowniclesErrorEmbed } from "../../messages/CrowniclesErrorEmbed";
import { KeycloakUser } from "../../../../Lib/src/keycloak/KeycloakUser";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import {
	crowniclesClient, keycloakConfig
} from "../../bot/CrowniclesShard";
import {
	CommandMissionsPacketReq,
	CommandMissionsPacketRes
} from "../../../../Lib/src/packets/commands/CommandMissionsPacket";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { MissionType } from "../../../../Lib/src/types/CompletedMission";
import { MissionUtils } from "../../utils/MissionUtils";
import {
	datesAreOnSameDay, finishInTimeDisplay, getTomorrowMidnight
} from "../../../../Lib/src/utils/TimeUtils";
import { PacketUtils } from "../../utils/PacketUtils";
import { MessageFlags } from "discord-api-types/v10";
import { Language } from "../../../../Lib/src/Language";
import { escapeUsername } from "../../../../Lib/src/utils/StringUtils";
import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, ComponentType, Message, User, SlashCommandBuilder
} from "discord.js";
import { KingChallengeProgress } from "../../../../Lib/src/types/KingChallenge";
import { KingChallengeConstants } from "../../../../Lib/src/constants/KingChallengeConstants";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { StringUtils } from "../../utils/StringUtils";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { QuestProgress } from "../../../../Lib/src/types/QuestProgress";
import { QuestUtils } from "../../utils/QuestUtils";
import {
	buildQuestDetailsRows, getQuestDetailsDescription, getQuestDetailsPageId, getQuestsDescription, QuestDetailsPageId
} from "./QuestsPages";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";

const MISSIONS_PAGE_IDS = {
	MISSIONS: "missions",
	KING_CHALLENGE: "kingChallenge",
	QUESTS: "quests",
	COMPLETED_QUESTS: "completedQuests"
} as const;

type MissionsPageId = typeof MISSIONS_PAGE_IDS[keyof typeof MISSIONS_PAGE_IDS];

/**
 * Tabs always shown below the missions command
 */
const MISSIONS_TABS = [
	MISSIONS_PAGE_IDS.MISSIONS,
	MISSIONS_PAGE_IDS.KING_CHALLENGE,
	MISSIONS_PAGE_IDS.QUESTS
] as const;

type MissionsTabId = typeof MISSIONS_TABS[number];

const MISSIONS_TAB_EMOTES: Record<MissionsTabId, string> = {
	[MISSIONS_PAGE_IDS.MISSIONS]: CrowniclesIcons.missions.sideMission,
	[MISSIONS_PAGE_IDS.KING_CHALLENGE]: CrowniclesIcons.kingChallenge.icon,
	[MISSIONS_PAGE_IDS.QUESTS]: CrowniclesIcons.quests.icon
};

type QuestsPageId = typeof MISSIONS_PAGE_IDS.QUESTS | typeof MISSIONS_PAGE_IDS.COMPLETED_QUESTS;

/**
 * Emotes of the buttons leading to the ongoing quests and to the completed ones
 */
const QUESTS_OPTION_EMOTES: Record<QuestsPageId, string> = {
	[MISSIONS_PAGE_IDS.QUESTS]: CrowniclesIcons.quests.stepCurrent,
	[MISSIONS_PAGE_IDS.COMPLETED_QUESTS]: CrowniclesIcons.quests.stepDone
};

const MISSIONS_TAB_BUTTON_PREFIX = "missions_tab_";

const QUESTS_OPTION_BUTTON_PREFIX = "missions_quests_";

type MissionsEmbedAuthor = {
	discordUser: User | null;
	pseudo: string;
};

type DisplayedPageId = MissionsPageId | QuestDetailsPageId;

/**
 * Every page of the command, the details pages being only there for the ongoing quests
 */
type MissionsPages = Record<MissionsPageId, CrowniclesEmbed> & Partial<Record<QuestDetailsPageId, CrowniclesEmbed>>;

type DisplayedQuests = {
	ongoing: QuestProgress[];
	completed: QuestProgress[];
};

/**
 * Get the packet to send to the server
 * @param interaction
 * @param keycloakUser
 */
async function getPacket(interaction: CrowniclesInteraction, keycloakUser: KeycloakUser): Promise<CommandMissionsPacketReq | null> {
	const askedPlayer = await PacketUtils.prepareAskedPlayer(interaction, keycloakUser);
	if (!askedPlayer) {
		return null;
	}
	return makePacket(CommandMissionsPacketReq, { askedPlayer });
}

/**
 * Handle the case where the player is not found
 * @param context
 */
export async function handleCommandMissionPlayerNotFoundPacket(context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	await interaction?.reply({
		embeds: [new CrowniclesErrorEmbed(interaction.user, context, interaction, i18n.t("error:playerDoesntExist", { lng: interaction.userLanguage }))],
		flags: MessageFlags.Ephemeral
	});
}

/**
 * Get the campaign mission part of the missions command's response
 * @param packet
 * @param lng
 */
function getCampaignMissionPart(packet: CommandMissionsPacketRes, lng: Language): string {
	// campaignProgression is at 0 if its completed
	if (!packet.campaignProgression) {
		return i18n.t("commands:missions.subcategories.campaignCompleted", { lng });
	}

	const campaignMission = packet.missions.find(mission => mission.missionType === MissionType.CAMPAIGN);
	if (!campaignMission) {
		throw new Error("The missions packet has a campaign progression but no campaign mission");
	}

	return StringUtils.joinLines([
		i18n.t("commands:missions.subcategories.campaignCurrent", {
			lng,
			current: packet.campaignProgression,
			max: packet.maxCampaignNumber
		}),
		i18n.t("commands:missions.missionDisplay", {
			lng,
			mission: MissionUtils.formatBaseMission(campaignMission, lng),
			progressionBar: MissionUtils.generateDisplayProgression(campaignMission.numberDone, campaignMission.missionObjective),
			current: campaignMission.numberDone,
			objective: campaignMission.missionObjective,
			context: "campaign"
		}),
		MissionUtils.formatOnboardingAdvice(packet.campaignProgression, campaignMission.missionId, lng)
	]);
}

/**
 * Get the daily mission part of the missions command's response
 * @param packet
 * @param lng
 */
function getDailyMissionPart(packet: CommandMissionsPacketRes, lng: Language): string {
	const dailyMission = packet.missions.find(mission => mission.missionType === MissionType.DAILY)!;
	const missionDisplayKey = datesAreOnSameDay(
		new Date(), // Current date
		new Date(dailyMission.expiresAt ?? 0) // Date of the daily mission or 0 if it's not set
	)
		? "dailyFinished"
		: "missionDisplay";

	return `${i18n.t("commands:missions.subcategories.daily", {
		lng
	})}\n${i18n.t(`commands:missions.${missionDisplayKey}`, {
		lng,
		time: finishInTimeDisplay(getTomorrowMidnight()),
		mission: MissionUtils.formatBaseMission(dailyMission, lng),
		progressionBar: MissionUtils.generateDisplayProgression(dailyMission.numberDone, dailyMission.missionObjective),
		current: dailyMission.numberDone,
		objective: dailyMission.missionObjective,
		context: "other"
	})}`;
}

/**
 * Get the side missions part of the missions command's response
 * @param packet
 * @param lng
 */
function getSideMissionsPart(packet: CommandMissionsPacketRes, lng: Language): string {
	const sideMissions = packet.missions.filter(mission => mission.missionType === MissionType.NORMAL);
	return `${i18n.t("commands:missions.subcategories.sideMissions", {
		lng,
		current: sideMissions.length,
		max: packet.maxSideMissionSlots
	})}\n${sideMissions.length > 0
		? sideMissions.map(mission => i18n.t("commands:missions.missionDisplay", {
			lng,
			mission: MissionUtils.formatBaseMission(mission, lng),
			progressionBar: MissionUtils.generateDisplayProgression(mission.numberDone, mission.missionObjective),
			current: mission.numberDone,
			objective: mission.missionObjective,
			time: finishInTimeDisplay(new Date(mission.expiresAt!)),
			context: "other"
		}))
			.join("\n\n")
		: i18n.t("commands:missions.noCurrentMissions", {
			lng
		})}`;
}

/**
 * Objective of the next tier of the king's challenge, displayed like a mission, or the completion of the challenge
 */
function getKingChallengeObjective(progress: KingChallengeProgress, lng: Language): string {
	const time = finishInTimeDisplay(new Date(progress.nextResetDate));
	if (progress.tier >= progress.thresholds.length) {
		return i18n.t("commands:missions.kingChallenge.completed", {
			lng,
			time
		});
	}
	const objective = progress.thresholds[progress.tier];
	return i18n.t("commands:missions.kingChallenge.nextTier", {
		lng,
		time,
		nextTier: progress.tier + 1,
		progressionBar: MissionUtils.generateDisplayProgression(progress.weeklyScore, objective),
		current: progress.weeklyScore,
		objective
	});
}

/**
 * One line per tier of the king's challenge, with its threshold, its rewards and whether it is already reached
 */
function getKingChallengeTierLines(progress: KingChallengeProgress, lng: Language): string[] {
	return progress.thresholds.map((threshold, index) => {
		const reward = KingChallengeConstants.REWARDS[index];
		return i18n.t("commands:missions.kingChallenge.tier", {
			lng,
			status: index < progress.tier ? "tierReached" : "tierPending",
			tier: index + 1,
			threshold,
			rewards: MissionUtils.formatRewards({
				moneyDisplay: reward.money,
				tokensDisplay: reward.tokens,
				gemsDisplay: reward.gems
			}, lng)
		});
	});
}

/**
 * Description of the king's challenge sub-page of the missions command
 */
function getKingChallengeDescription(progress: KingChallengeProgress, lng: Language): string {
	return StringUtils.joinParagraphs([
		i18n.t("commands:missions.kingChallenge.description", { lng }),
		StringUtils.joinLines([
			i18n.t("commands:missions.kingChallenge.header", {
				lng,
				tier: progress.tier,
				tierCount: progress.thresholds.length
			}),
			getKingChallengeObjective(progress, lng)
		]),
		StringUtils.joinLines(getKingChallengeTierLines(progress, lng))
	]);
}

/**
 * Description of the completed quests sub-page of the missions command, one line per completed quest
 */
function getCompletedQuestsDescription(completedQuests: QuestProgress[], lng: Language): string {
	return completedQuests.length > 0
		? StringUtils.joinLines(completedQuests.map(quest => QuestUtils.formatCompletedQuest(quest, lng)))
		: i18n.t("commands:missions.quests.noCompletedQuest", { lng });
}

/**
 * Build an embed of the missions command with the author of the displayed missions
 */
function buildMissionsCommandEmbed(author: MissionsEmbedAuthor, title: string, description: string): CrowniclesEmbed {
	const embed = new CrowniclesEmbed().setDescription(description);
	return author.discordUser ? embed.formatAuthor(title, author.discordUser) : embed.setTitle(title);
}

/**
 * Whether a page belongs to the quests tab: the ongoing quests, the completed ones or the details of a quest
 */
function isInQuestsTab(page: DisplayedPageId): page is QuestsPageId | QuestDetailsPageId {
	return page !== MISSIONS_PAGE_IDS.MISSIONS && page !== MISSIONS_PAGE_IDS.KING_CHALLENGE;
}

/**
 * The tabs of the missions command: the tab of the displayed page is disabled, and every tab once no page is displayed anymore
 */
function buildTabsRow(displayedPage: DisplayedPageId | null, lng: Language): ActionRowBuilder<ButtonBuilder> {
	const displayedTab = displayedPage !== null && isInQuestsTab(displayedPage) ? MISSIONS_PAGE_IDS.QUESTS : displayedPage;
	return new ActionRowBuilder<ButtonBuilder>().addComponents(MISSIONS_TABS
		.map(tab => new ButtonBuilder()
			.setCustomId(`${MISSIONS_TAB_BUTTON_PREFIX}${tab}`)
			.setLabel(i18n.t(`commands:missions.pages.${tab}`, { lng }))
			.setEmoji(MISSIONS_TAB_EMOTES[tab])
			.setStyle(ButtonStyle.Secondary)
			.setDisabled(displayedTab === null || tab === displayedTab)));
}

/**
 * The button leading to the ongoing quests or to the completed ones
 */
function buildQuestsOptionRow(target: QuestsPageId, quests: DisplayedQuests, lng: Language): ActionRowBuilder<ButtonBuilder> {
	return new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder()
		.setCustomId(`${QUESTS_OPTION_BUTTON_PREFIX}${target}`)
		.setLabel(i18n.t(`commands:missions.quests.options.${target}`, {
			lng,
			count: target === MISSIONS_PAGE_IDS.QUESTS ? quests.ongoing.length : quests.completed.length
		}))
		.setEmoji(QUESTS_OPTION_EMOTES[target])
		.setStyle(ButtonStyle.Secondary));
}

/**
 * Buttons of the quests tab: the ongoing quests lead to the details of each one, and to the completed quests once there is one.
 * Every other page leads back to the ongoing quests
 */
function buildQuestsRows(displayedPage: QuestsPageId | QuestDetailsPageId, quests: DisplayedQuests, lng: Language): ActionRowBuilder<ButtonBuilder>[] {
	if (displayedPage !== MISSIONS_PAGE_IDS.QUESTS) {
		return [buildQuestsOptionRow(MISSIONS_PAGE_IDS.QUESTS, quests, lng)];
	}
	return [
		...buildQuestDetailsRows(quests.ongoing, QUESTS_OPTION_BUTTON_PREFIX, lng),
		...quests.completed.length > 0 ? [buildQuestsOptionRow(MISSIONS_PAGE_IDS.COMPLETED_QUESTS, quests, lng)] : []
	];
}

/**
 * Components below a page of the missions command: the tabs, plus the buttons of the quests tab while one of its pages is displayed
 */
function buildPageComponents(displayedPage: DisplayedPageId | null, quests: DisplayedQuests, lng: Language): ActionRowBuilder<ButtonBuilder>[] {
	const tabsRow = buildTabsRow(displayedPage, lng);
	return displayedPage !== null && isInQuestsTab(displayedPage)
		? [tabsRow, ...buildQuestsRows(displayedPage, quests, lng)]
		: [tabsRow];
}

function getPageOfButton(customId: string, pages: MissionsPages): DisplayedPageId | undefined {
	return (Object.keys(pages) as DisplayedPageId[])
		.find(page => customId === `${MISSIONS_TAB_BUTTON_PREFIX}${page}` || customId === `${QUESTS_OPTION_BUTTON_PREFIX}${page}`);
}

/**
 * Let the player who asked switch between the pages of the missions command
 */
function setupMissionsPagesCollector(message: Message, interaction: CrowniclesInteraction, pages: MissionsPages, quests: DisplayedQuests): void {
	const lng = interaction.userLanguage;
	const collector = message.createMessageComponentCollector({
		componentType: ComponentType.Button,
		filter: (buttonInteraction: ButtonInteraction) => {
			if (buttonInteraction.user.id !== interaction.user.id) {
				sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
				return false;
			}
			return getPageOfButton(buttonInteraction.customId, pages) !== undefined;
		},
		time: Constants.MESSAGES.COLLECTOR_TIME
	});

	collector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		const page = getPageOfButton(buttonInteraction.customId, pages);
		const embed = page && pages[page];
		if (!embed) {
			return;
		}
		await buttonInteraction.update({
			embeds: [embed],
			components: buildPageComponents(page, quests, lng)
		});
	});

	collector.on("end", async () => {
		await message.edit({ components: buildPageComponents(null, quests, lng) })
			.catch(() => undefined);
	});
}

/**
 * Handle the response of the missions command
 * @param packet
 * @param context
 */
export async function handleCommandMissionsPacketRes(packet: CommandMissionsPacketRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const getUser = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, packet.keycloakId!);
	if (getUser.isError) {
		return;
	}
	const discordUser = getUser.payload.user.attributes.discordId
		? crowniclesClient.users.cache.get(getUser.payload.user.attributes.discordId[0]) ?? await crowniclesClient.users.fetch(getUser.payload.user.attributes.discordId[0])
		: null;
	const author: MissionsEmbedAuthor = {
		discordUser,
		pseudo: escapeUsername(discordUser?.displayName ?? getUser.payload.user.username)
	};

	const quests: DisplayedQuests = {
		ongoing: QuestProgressUtils.sortByCompletion(packet.quests.filter(quest => !QuestProgressUtils.isCompleted(quest))),
		completed: packet.quests.filter(QuestProgressUtils.isCompleted)
	};
	const pages: MissionsPages = {
		missions: buildMissionsCommandEmbed(author, i18n.t("commands:missions.title", {
			lng,
			pseudo: author.pseudo
		}), StringUtils.joinLines([
			getCampaignMissionPart(packet, lng),
			getDailyMissionPart(packet, lng),
			getSideMissionsPart(packet, lng)
		])),
		kingChallenge: buildMissionsCommandEmbed(author, i18n.t("commands:missions.kingChallenge.title", {
			lng,
			pseudo: author.pseudo
		}), getKingChallengeDescription(packet.kingChallenge, lng)),
		quests: buildMissionsCommandEmbed(author, i18n.t("commands:missions.quests.title", {
			lng,
			pseudo: author.pseudo
		}), getQuestsDescription(quests.ongoing, lng)),
		completedQuests: buildMissionsCommandEmbed(author, i18n.t("commands:missions.quests.completedTitle", {
			lng,
			pseudo: author.pseudo
		}), getCompletedQuestsDescription(quests.completed, lng)),
		...Object.fromEntries(quests.ongoing.map(quest => [
			getQuestDetailsPageId(quest.questId),
			buildMissionsCommandEmbed(author, i18n.t("commands:missions.quests.title", {
				lng,
				pseudo: author.pseudo
			}), getQuestDetailsDescription(quest, lng))
		]))
	};

	const msg = await interaction.replyWithMessage({
		embeds: [pages.missions],
		components: buildPageComponents(MISSIONS_PAGE_IDS.MISSIONS, quests, lng)
	});
	if (msg) {
		setupMissionsPagesCollector(msg, interaction, pages, quests);
	}
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("missions")
		.addUserOption(option =>
			SlashCommandBuilderGenerator.generateOption("missions", "user", option)
				.setRequired(false))
		.addIntegerOption(option =>
			SlashCommandBuilderGenerator.generateOption("missions", "rank", option)
				.setRequired(false)) as SlashCommandBuilder,
	getPacket,
	mainGuildCommand: false
};
