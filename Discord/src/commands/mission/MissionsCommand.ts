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
import { disableV2Containers } from "../../messages/CrowniclesNestedMenus";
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
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, ComponentType, ContainerBuilder, Message, SlashCommandBuilder, TextDisplayBuilder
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
	buildQuestSections, getQuestDetailsDescription, getQuestDetailsPageId, getQuestsDescription, QuestDetailsPageId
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

type MissionsPage = {
	title: string;
	description: string;
};

type DisplayedPageId = MissionsPageId | QuestDetailsPageId;

/**
 * Every page of the command, the details pages being only there for the ongoing quests
 */
type MissionsPages = Record<MissionsPageId, MissionsPage> & Partial<Record<QuestDetailsPageId, MissionsPage>>;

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
 * Whether a page belongs to the quests tab: the ongoing quests, the completed ones or the details of a quest
 */
function isInQuestsTab(page: DisplayedPageId): page is QuestsPageId | QuestDetailsPageId {
	return page !== MISSIONS_PAGE_IDS.MISSIONS && page !== MISSIONS_PAGE_IDS.KING_CHALLENGE;
}

/**
 * The tabs of the missions command: the tab of the displayed page is disabled
 */
function buildTabsRow(displayedPage: DisplayedPageId, lng: Language): ActionRowBuilder<ButtonBuilder> {
	const displayedTab = isInQuestsTab(displayedPage) ? MISSIONS_PAGE_IDS.QUESTS : displayedPage;
	return new ActionRowBuilder<ButtonBuilder>().addComponents(MISSIONS_TABS
		.map(tab => new ButtonBuilder()
			.setCustomId(`${MISSIONS_TAB_BUTTON_PREFIX}${tab}`)
			.setLabel(i18n.t(`commands:missions.pages.${tab}`, { lng }))
			.setEmoji(MISSIONS_TAB_EMOTES[tab])
			.setStyle(ButtonStyle.Secondary)
			.setDisabled(tab === displayedTab)));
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
 * Buttons below a page of the quests tab: the ongoing quests lead to the completed ones once there is one, every other page leads back to them
 */
function buildQuestsRows(displayedPage: QuestsPageId | QuestDetailsPageId, quests: DisplayedQuests, lng: Language): ActionRowBuilder<ButtonBuilder>[] {
	if (displayedPage !== MISSIONS_PAGE_IDS.QUESTS) {
		return [buildQuestsOptionRow(MISSIONS_PAGE_IDS.QUESTS, quests, lng)];
	}
	return quests.completed.length > 0 ? [buildQuestsOptionRow(MISSIONS_PAGE_IDS.COMPLETED_QUESTS, quests, lng)] : [];
}

/**
 * Display of a page of the missions command: its text, the summary of each quest on the ongoing quests page, then the tabs
 */
function buildPageContainer(pageId: DisplayedPageId, page: MissionsPage, quests: DisplayedQuests, lng: Language): ContainerBuilder {
	const container = new ContainerBuilder().addTextDisplayComponents(
		new TextDisplayBuilder().setContent(StringUtils.formatHeader(page.title)),
		new TextDisplayBuilder().setContent(page.description)
	);
	if (pageId === MISSIONS_PAGE_IDS.QUESTS) {
		container.addSectionComponents(buildQuestSections(quests.ongoing, QUESTS_OPTION_BUTTON_PREFIX, lng));
	}
	return container.addActionRowComponents(
		buildTabsRow(pageId, lng),
		...isInQuestsTab(pageId) ? buildQuestsRows(pageId, quests, lng) : []
	);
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
	let displayedContainer = buildPageContainer(MISSIONS_PAGE_IDS.MISSIONS, pages.missions, quests, lng);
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
		const pageId = getPageOfButton(buttonInteraction.customId, pages);
		const page = pageId && pages[pageId];
		if (!page) {
			return;
		}
		displayedContainer = buildPageContainer(pageId, page, quests, lng);
		await buttonInteraction.update({ components: [displayedContainer] });
	});

	collector.on("end", async () => {
		disableV2Containers([displayedContainer]);
		await message.edit({ components: [displayedContainer] })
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
	const pseudo = escapeUsername(discordUser?.displayName ?? getUser.payload.user.username);

	const quests: DisplayedQuests = {
		ongoing: QuestProgressUtils.sortByCompletion(packet.quests.filter(quest => !QuestProgressUtils.isCompleted(quest))),
		completed: packet.quests.filter(QuestProgressUtils.isCompleted)
	};
	const questsTitle = i18n.t("commands:missions.quests.title", {
		lng, pseudo
	});
	const pages: MissionsPages = {
		missions: {
			title: i18n.t("commands:missions.title", {
				lng, pseudo
			}),
			description: StringUtils.joinLines([
				getCampaignMissionPart(packet, lng),
				getDailyMissionPart(packet, lng),
				getSideMissionsPart(packet, lng)
			])
		},
		kingChallenge: {
			title: i18n.t("commands:missions.kingChallenge.title", {
				lng, pseudo
			}),
			description: getKingChallengeDescription(packet.kingChallenge, lng)
		},
		quests: {
			title: questsTitle,
			description: getQuestsDescription(quests.ongoing, lng)
		},
		completedQuests: {
			title: i18n.t("commands:missions.quests.completedTitle", {
				lng, pseudo
			}),
			description: getCompletedQuestsDescription(quests.completed, lng)
		},
		...Object.fromEntries(quests.ongoing.map(quest => [
			getQuestDetailsPageId(quest.questId),
			{
				title: questsTitle,
				description: getQuestDetailsDescription(quest, lng)
			}
		]))
	};

	const msg = await interaction.replyWithMessage({
		components: [buildPageContainer(MISSIONS_PAGE_IDS.MISSIONS, pages.missions, quests, lng)],
		flags: MessageFlags.IsComponentsV2,

		// Unlike an embed, a text component notifies the mentions it holds, and the title holds the name of a player
		allowedMentions: { parse: [] }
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
