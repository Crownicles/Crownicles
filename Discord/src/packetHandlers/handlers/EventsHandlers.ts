import { packetHandler } from "../PacketHandler";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../bot/DiscordCache";
import i18n from "../../translations/i18n";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { CommandReportChooseDestinationRes } from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { KeycloakUtils } from "../../../../Lib/src/keycloak/KeycloakUtils";
import {
	crowniclesClient, keycloakConfig
} from "../../bot/CrowniclesShard";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import {
	asMinutes, minutesToHours, printTimeBeforeDate
} from "../../../../Lib/src/utils/TimeUtils";
import { RespawnConstants } from "../../../../Lib/src/constants/RespawnConstants";
import {
	collectRespawnPreview, respawnPreviewRow
} from "../../commands/player/RespawnCommand";
import { GuildLevelUpPacket } from "../../../../Lib/src/packets/events/GuildLevelUpPacket";
import { MissionsCompletedPacket } from "../../../../Lib/src/packets/events/MissionsCompletedPacket";
import { MissionsExpiredPacket } from "../../../../Lib/src/packets/events/MissionsExpiredPacket";
import { PlayerDeathPacket } from "../../../../Lib/src/packets/events/PlayerDeathPacket";
import { PlayerDebtRepayablePacket } from "../../../../Lib/src/packets/events/PlayerDebtRepayablePacket";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerHealthAffectedPacket } from "../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { PlayerAffectionHealthLostPacket } from "../../../../Lib/src/packets/events/PlayerAffectionHealthLostPacket";
import {
	buildAlterationEndedDescription, formatAffectionNotice, formatHealthShare
} from "../../utils/AlterationDisplayUtils";
import { sendWithRemedies } from "../../utils/AffectionDetails";
import { PlayerLeavePveIslandPacket } from "../../../../Lib/src/packets/events/PlayerLeavePveIslandPacket";
import { PlayerLevelUpPacket } from "../../../../Lib/src/packets/events/PlayerLevelUpPacket";
import { PlayerReceivePetPacket } from "../../../../Lib/src/packets/events/PlayerReceivePetPacket";
import { RoyalLetterPacket } from "../../../../Lib/src/packets/events/RoyalLetterPacket";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import { GuildConstants } from "../../../../Lib/src/constants/GuildConstants";
import { buildRecipeDiscoveryMessage } from "../../utils/CookingDisplayUtils";

import { GiveFoodToGuildPacket } from "../../../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import { NoFoodSpaceInGuildPacket } from "../../../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";
import { MissionUtils } from "../../utils/MissionUtils";
import { withMoneyBlessing } from "../../utils/MoneyDisplayUtils";
import {
	CompletedMission, MissionType
} from "../../../../Lib/src/types/CompletedMission";
import {
	Language, LANGUAGE
} from "../../../../Lib/src/Language";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { CrowniclesErrorEmbed } from "../../messages/CrowniclesErrorEmbed";
import { escapeUsername } from "../../../../Lib/src/utils/StringUtils";
import { StringUtils } from "../../utils/StringUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { KingChallengeTierReachedPacket } from "../../../../Lib/src/packets/events/KingChallengeTierReachedPacket";
import { KingChallengeConstants } from "../../../../Lib/src/constants/KingChallengeConstants";
import { TokensConstants } from "../../../../Lib/src/constants/TokensConstants";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { QuestUpdatedPacket } from "../../../../Lib/src/packets/events/QuestUpdatedPacket";
import { QuestUtils } from "../../utils/QuestUtils";
import {
	CollectionQuestProgress, QuestProgress, StepQuestProgress
} from "../../../../Lib/src/types/QuestProgress";
import {
	CollectionQuestCategoryId, QUEST_UPDATE_KINDS, QuestUpdateKind
} from "../../../../Lib/src/constants/QuestConstants";
import { QuestProgressUtils } from "../../../../Lib/src/utils/QuestProgressUtils";
import { APIEmbedField } from "discord.js";

type MissionRewardTotals = {
	gems: number;
	points: number;
	money: number;
	xp: number;
	tokens: number;
};

/**
 * Group completed missions by type (formatted) and sum their rewards.
 */
function buildCompletedMissionData(missions: CompletedMission[], lng: Language): {
	missionLists: Record<MissionType, string[]>;
	totals: MissionRewardTotals;
} {
	const missionLists: Record<MissionType, string[]> = {
		[MissionType.CAMPAIGN]: [],
		[MissionType.DAILY]: [],
		[MissionType.NORMAL]: []
	};
	const totals: MissionRewardTotals = {
		gems: 0, points: 0, money: 0, xp: 0, tokens: 0
	};
	for (const mission of missions) {
		totals.gems += mission.gemsToWin;
		totals.points += mission.pointsToWin;
		totals.money += mission.moneyToWin;
		totals.xp += mission.xpToWin;
		totals.tokens += mission.tokensToWin ?? 0;
		missionLists[mission.missionType].push(MissionUtils.formatCompletedMission(mission, lng));
	}
	return {
		missionLists, totals
	};
}

/**
 * Build the lines summarizing the total rewards, or the "no rewards" line when everything is zero.
 */
function buildTotalRewardsLines(totals: MissionRewardTotals, lng: Language): string[] {
	const rewards = [
		{
			value: totals.gems, key: "gems"
		},
		{
			value: totals.points, key: "points"
		},
		{
			value: totals.money, key: "money"
		},
		{
			value: totals.xp, key: "xp"
		},
		{
			value: totals.tokens, key: "tokens"
		}
	];
	const lines = rewards
		.filter(reward => reward.value > 0)
		.map(reward => i18n.t(`notifications:missions.completed.totalDisplay.${reward.key}`, {
			count: reward.value,
			lng
		}));
	return lines.length === 0
		? [i18n.t("notifications:missions.completed.noRewards", { lng })]
		: lines;
}

/**
 * Build a notification embed authored by the target player, falling back to a plain title
 * when their Discord user is not cached. Returns null when the Keycloak user is gone.
 */
async function buildPlayerNotificationEmbed(
	keycloakId: string,
	notificationName: string,
	buildTitle: (pseudo: string) => string
): Promise<CrowniclesEmbed | null> {
	const getUser = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, keycloakId);
	if (getUser.isError) {
		// User may have been deleted from Keycloak, skip this notification
		CrowniclesLogger.warn(`Keycloak user with id ${keycloakId} not found, skipping ${notificationName} notification`);
		return null;
	}
	const user = getUser.payload.user;
	const discordId = user.attributes.discordId?.[0] ?? null;
	const discordUser = discordId ? crowniclesClient.users.cache.get(discordId) : null;
	const titleText = buildTitle(escapeUsername(user.attributes.gameUsername[0]));

	return discordUser
		? new CrowniclesEmbed().formatAuthor(titleText, discordUser)
		: new CrowniclesEmbed().setTitle(titleText);
}

/**
 * A notification about the alterations of a player
 */
type AlterationNotification = {

	// Name of the notification in the logs
	name: string;

	titleKey: string | ((pseudo: string, lng: Language) => string);

	buildDescription: (lng: Language) => string;
	sheet?: PlayerAffectionFallenPacket["sheet"];
};

/**
 * Send a notification about the alterations of a player in the channel of its interaction
 * @param context
 * @param keycloakId
 * @param notification
 */
async function sendAlterationNotification(context: PacketContext, keycloakId: string, notification: AlterationNotification): Promise<void> {
	const interaction = context.discord ? DiscordCache.getInteraction(context.discord.interaction) : null;
	if (!interaction) {
		return;
	}

	const lng = interaction.userLanguage;
	const { titleKey } = notification;
	const embed = await buildPlayerNotificationEmbed(keycloakId, notification.name, pseudo => typeof titleKey === "function"
		? titleKey(pseudo, lng)
		: i18n.t(titleKey, {
			lng, pseudo
		}));
	if (!embed) {
		return;
	}

	const sheet = keycloakId === context.keycloakId ? notification.sheet : undefined;
	await sendWithRemedies(interaction, sheet, {
		embeds: [embed.setDescription(notification.buildDescription(lng))]
	}, options => interaction.channel.send(options));
}

/**
 * Story told by a quest update: what the quest is about when it is obtained, and how it ends when it is completed
 */
function getQuestUpdateStory(quest: QuestProgress, updateKind: QuestUpdateKind, lng: Language): string | null {
	switch (updateKind) {
		case QUEST_UPDATE_KINDS.OBTAINED:
			return QuestUtils.getDescription(quest, lng);
		case QUEST_UPDATE_KINDS.COMPLETED:
			return QuestUtils.getEnding(quest, lng);
		default:
			return null;
	}
}

/**
 * Description of a quest update: the quest, its story when it is obtained or completed, and its progression.
 * A collection quest also lists the progression of its categories, which tells where to look for its next items
 */
function buildQuestUpdatedDescription(quest: QuestProgress, updateKind: QuestUpdateKind, lng: Language): string {
	const story = getQuestUpdateStory(quest, updateKind, lng);
	return StringUtils.joinLines([
		QuestUtils.formatHeader(quest, lng),
		story && i18n.t("notifications:quests.description", {
			lng,
			description: story
		}),
		QuestUtils.formatProgression(quest, lng),
		...QuestProgressUtils.isStepQuest(quest) ? [] : quest.categories.map(category => QuestUtils.formatCategory(quest, category, lng))
	]);
}

function buildQuestCompletedField(quest: QuestProgress, lng: Language): APIEmbedField {
	return {
		name: i18n.t("notifications:quests.completed", { lng }),
		value: QuestProgressUtils.isStepQuest(quest)
			? i18n.t("notifications:quests.completedValue", { lng })
			: i18n.t(`commands:missions.quests.list.${quest.questId}.completedValue`, { lng })
	};
}

/**
 * Fields of a step quest update: the step just completed, then the next step or the completion of the quest
 */
function buildStepQuestUpdatedFields(quest: StepQuestProgress, updateKind: QuestUpdateKind, lng: Language): APIEmbedField[] {
	return [
		{
			name: i18n.t("notifications:quests.stepDone", { lng }),
			value: QuestUtils.getStep(quest, quest.stepsDone - 1, lng).label
		},
		updateKind === QUEST_UPDATE_KINDS.COMPLETED
			? buildQuestCompletedField(quest, lng)
			: {
				name: i18n.t("notifications:quests.nextStep", { lng }),
				value: i18n.t("notifications:quests.nextStepValue", {
					lng,
					...QuestUtils.getStep(quest, quest.stepsDone, lng)
				})
			}
	];
}

/**
 * Fields of a collection quest update: the categories just completed, then the completion of the quest
 */
function buildCollectionQuestUpdatedFields(
	quest: CollectionQuestProgress,
	update: QuestUpdateKind,
	completedCategoryIds: readonly CollectionQuestCategoryId[],
	lng: Language
): APIEmbedField[] {
	const completedCategories = quest.categories.filter(category => completedCategoryIds.includes(category.categoryId));
	return [
		...completedCategories.length > 0
			? [
				{
					name: i18n.t("notifications:quests.categoriesCompleted", {
						lng,
						count: completedCategories.length
					}),
					value: StringUtils.joinLines(completedCategories.map(category => i18n.t(`commands:missions.quests.list.${quest.questId}.categoryCompleted`, {
						lng,
						...QuestUtils.getCategoryIconAndLabel(quest, category, lng)
					})))
				}
			]
			: [],
		...update === QUEST_UPDATE_KINDS.COMPLETED ? [buildQuestCompletedField(quest, lng)] : []
	];
}

/**
 * Fields of a quest update: what the update completed, then how to follow the quests
 */
function buildQuestUpdatedFields(packet: QuestUpdatedPacket, lng: Language): APIEmbedField[] {
	const quest = packet.quest;
	return [
		...QuestProgressUtils.isStepQuest(quest)
			? buildStepQuestUpdatedFields(quest, packet.update, lng)
			: buildCollectionQuestUpdatedFields(quest, packet.update, packet.completedCategories ?? [], lng),
		{
			name: i18n.t("notifications:quests.journal", { lng }),
			value: i18n.t("notifications:quests.journalValue", { lng })
		}
	];
}

/**
 * Lines describing a king's challenge crossing: the rewards, then the next goal
 */
function buildKingChallengeTierReachedLines(packet: KingChallengeTierReachedPacket, lng: Language): string[] {
	const lines = [
		i18n.t("notifications:kingChallenge.rewards", {
			lng,
			rewards: MissionUtils.formatRewards({
				moneyDisplay: packet.reward.money,
				tokensDisplay: packet.reward.tokens,
				gemsDisplay: packet.reward.gems
			}, lng)
		})
	];
	if (packet.pointsToNextTier === undefined) {
		lines.push(i18n.t("notifications:kingChallenge.completed", { lng }));
		return lines;
	}
	lines.push(i18n.t("notifications:kingChallenge.nextTier", {
		lng,
		points: packet.pointsToNextTier
	}));

	// Many players keep their tokens unused out of fear of running short: remind them what they are for
	if (packet.ownedTokens >= TokensConstants.MAX) {
		lines.push(i18n.t("notifications:kingChallenge.useTokens", {
			lng,
			tokens: packet.ownedTokens
		}));
	}
	return lines;
}

/**
 * How the player took the road: sent back by an outcome, drawn at random by an affection, or chosen
 */
function getDestinationKind(packet: CommandReportChooseDestinationRes): "goBackMap" | "randomMap" | "choseMap" {
	if (packet.isGoingBack) {
		return "goBackMap";
	}
	return packet.randomDestinationAffectionId ? "randomMap" : "choseMap";
}

/**
 * Name of a map type as written in the middle of a sentence: only German keeps the capital letter of its nouns
 */
function getMapTypeInSentence(mapTypeId: string, lng: Language): string {
	const mapTypeName = i18n.t(`models:map_types.${mapTypeId}.name`, { lng });
	return lng === LANGUAGE.GERMAN ? mapTypeName : mapTypeName.toLowerCase();
}

export default class EventsHandlers {
	@packetHandler(CommandReportChooseDestinationRes)
	async chooseDestinationRes(context: PacketContext, packet: CommandReportChooseDestinationRes): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);

		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const embed = new CrowniclesEmbed();
		embed.formatAuthor(i18n.t("commands:report.destinationTitle", {
			lng,
			pseudo: await DisplayUtils.getEscapedUsername(context.keycloakId!, lng)
		}), interaction.user);
		let time = packet.tripDuration;
		const timeDisplay = i18n.formatDuration(packet.tripDuration, lng);
		const destinationKind = getDestinationKind(packet);
		let i18nTr: string;
		if (time < 60) {
			i18nTr = `commands:report.${destinationKind}Minutes`;
		}
		else {
			time = Math.round(minutesToHours(asMinutes(packet.tripDuration)));
			i18nTr = `commands:report.${destinationKind}`;
		}
		embed.setDescription(StringUtils.joinParagraphs([
			i18n.t(i18nTr, {
				count: time,
				lng,
				mapPrefix: i18n.t(`models:map_types.${packet.mapTypeId}.prefix`, { lng }),
				mapType: getMapTypeInSentence(packet.mapTypeId, lng),
				mapEmote: CrowniclesIcons.mapTypes[packet.mapTypeId],
				mapName: i18n.t(`models:map_locations.${packet.mapId}.name`, { lng }),
				time,
				timeDisplay,
				affectionId: packet.randomDestinationAffectionId
			}),
			packet.cityStayScore
				? i18n.t("commands:report.cityStayScore", {
					lng,
					count: packet.cityStayScore
				})
				: null
		]));

		// A click that could not be acknowledged accepts no follow-up: the destination is then sent in the channel
		const buttonClick = MessagesUtils.getButtonClick(context);
		if (buttonClick && await buttonClick.followUp({ embeds: [embed] })) {
			return;
		}

		await interaction.channel.send({ embeds: [embed] });
	}

	@packetHandler(GuildLevelUpPacket)
	async guildLevelUp(context: PacketContext, packet: GuildLevelUpPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);

		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;

		await interaction.channel.send({
			embeds: [
				new CrowniclesEmbed()
					.setTitle(i18n.t("models:guilds.levelUpTitle", {
						lng,
						guild: packet.guildName
					}))
					.setDescription(i18n.t("models:guilds.levelUpDesc", {
						lng,
						level: packet.level
					}))
			]
		});
	}

	@packetHandler(MissionsCompletedPacket)
	async missionsCompleted(context: PacketContext, packet: MissionsCompletedPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const completedMissionsEmbed = await buildPlayerNotificationEmbed(packet.keycloakId!, "missions completed", pseudo => i18n.t("notifications:missions.completed.title", {
			lng,
			count: packet.missions.length,
			pseudo
		}));
		if (!completedMissionsEmbed) {
			return;
		}

		const {
			missionLists, totals
		} = buildCompletedMissionData(packet.missions, lng);
		const grouped = packet.missions.length > 1;
		for (const [missionType, missions] of Object.entries(missionLists)
			.filter(entry => entry[1].length !== 0)) {
			completedMissionsEmbed.addFields({
				name: i18n.t(`notifications:missions.completed.subcategories.${missionType}`, {
					lng,
					count: missions.length
				}),
				value: grouped ? missions.join("\n") : withMoneyBlessing(missions[0], packet.moneyBlessingBonus, lng)
			});
		}
		if (grouped) {
			completedMissionsEmbed.addFields({
				name: i18n.t("notifications:missions.completed.totalRewards", { lng }),
				value: withMoneyBlessing(buildTotalRewardsLines(totals, lng).join("\n"), packet.moneyBlessingBonus, lng)
			});
		}
		if (packet.nextCampaignMission) {
			completedMissionsEmbed.addFields({
				name: i18n.t("notifications:missions.completed.nextCampaignMission", { lng }),
				value: MissionUtils.formatBaseMission(packet.nextCampaignMission, lng)
			});
		}
		if (packet.discoveredRecipes) {
			completedMissionsEmbed.setDescription(buildRecipeDiscoveryMessage(packet.discoveredRecipes, lng));
		}
		await interaction.channel.send({ embeds: [completedMissionsEmbed] });
	}

	@packetHandler(MissionsExpiredPacket)
	async missionsExpired(context: PacketContext, packet: MissionsExpiredPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const embed = await buildPlayerNotificationEmbed(packet.keycloakId!, "missions expired", pseudo => i18n.t("notifications:missions.expired.title", {
			count: packet.missions.length,
			lng,
			pseudo
		}));
		if (!embed) {
			return;
		}

		let missionsExpiredDescription = "";
		for (const mission of packet.missions) {
			missionsExpiredDescription += `- ${MissionUtils.formatBaseMission(mission, lng)} (${mission.numberDone}/${mission.missionObjective})\n`;
		}

		embed.setDescription(i18n.t("notifications:missions.expired.description", {
			lng,
			count: packet.missions.length,
			missionsExpired: missionsExpiredDescription
		}));

		await interaction.channel.send({
			embeds: [embed]
		});
	}

	@packetHandler(PlayerDeathPacket)
	async playerDeath(context: PacketContext, packet: PlayerDeathPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);

		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;

		const recovery = {
			lng,
			percent: Math.round(RespawnConstants.HEALTH_RESTORED_RATIO * 100),
			time: printTimeBeforeDate(packet.fullRecoveryAt)
		};
		const message = await interaction.channel.send({
			components: [respawnPreviewRow(lng)],
			embeds: [
				new CrowniclesEmbed()
					.formatAuthor(i18n.t("models:players.koTitle", {
						lng,
						pseudo: escapeUsername(interaction.user.displayName)
					}), interaction.user)
					.setDescription(i18n.t("models:players.koDesc", recovery))
					.setErrorColor()
			]
		});

		if (message) {
			collectRespawnPreview(message, context);
		}
		await interaction.user.send({
			embeds: [
				new CrowniclesEmbed()
					.formatAuthor(i18n.t("models:players.koDmTitle", { lng }), interaction.user)
					.setDescription(i18n.t("models:players.koDmDesc", recovery))
			]
		}).catch(error => CrowniclesLogger.warn(`Could not send KO reminder: ${error}`));
	}

	@packetHandler(PlayerAlterationEndedPacket)
	async playerAlterationEnded(context: PacketContext, packet: PlayerAlterationEndedPacket): Promise<void> {
		await sendAlterationNotification(context, packet.keycloakId, {
			name: "alteration ended",
			titleKey: `models:alterations.ended.titles.${packet.alterationId}`,
			buildDescription: lng => buildAlterationEndedDescription(packet, lng)
		});
	}

	@packetHandler(PlayerAffectionFallenPacket)
	async playerAffectionFallen(context: PacketContext, packet: PlayerAffectionFallenPacket): Promise<void> {
		await sendAlterationNotification(context, packet.keycloakId, {
			name: "affection fallen",
			titleKey: packet.previousAffectionId
				? "commands:report.status.changed"
				: (pseudo, lng): string => `${pseudo} | ${i18n.t("models:alterations.nameWithEmote", {
					lng, affectionId: packet.sheet.affectionId
				})}`,
			buildDescription: lng => formatAffectionNotice(packet, lng, { nameInTitle: !packet.previousAffectionId }),
			sheet: packet.sheet
		});
	}

	@packetHandler(PlayerDebtRepayablePacket)
	async playerDebtRepayable(context: PacketContext, packet: PlayerDebtRepayablePacket): Promise<void> {
		const interaction = context.discord ? DiscordCache.getInteraction(context.discord.interaction) : null;
		if (!interaction || packet.keycloakId !== context.keycloakId) {
			return;
		}
		const lng = interaction.userLanguage;
		const embed = new CrowniclesEmbed()
			.formatAuthor(i18n.t("commands:report.debt.title", { lng }), interaction.user)
			.setDescription(i18n.t("commands:report.debt.nowRepayable", { lng }));
		await interaction.channel.send({ embeds: [embed] });
	}

	@packetHandler(PlayerHealthAffectedPacket)
	async playerHealthAffected(context: PacketContext, packet: PlayerHealthAffectedPacket): Promise<void> {
		await sendAlterationNotification(context, packet.keycloakId, {
			name: "health affected",
			titleKey: "models:alterations.healthShare.title",
			buildDescription: lng => formatHealthShare(packet.share, lng)
		});
	}

	@packetHandler(PlayerAffectionHealthLostPacket)
	async playerAffectionHealthLost(context: PacketContext, packet: PlayerAffectionHealthLostPacket): Promise<void> {
		await sendAlterationNotification(context, packet.keycloakId, {
			name: "affection health lost",
			titleKey: "models:alterations.spreadHealthLoss.title",
			buildDescription: lng => i18n.t("models:alterations.spreadHealthLoss.description", {
				lng,
				affectionId: packet.affectionId,
				health: packet.healthLost
			})
		});
	}

	@packetHandler(PlayerLeavePveIslandPacket)
	async playerLeavePveIsland(context: PacketContext, packet: PlayerLeavePveIslandPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);

		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		let desc = i18n.t("models:players.leavePVEIslandDescStart", {
			lng,
			moneyLost: packet.moneyLost
		});

		if (packet.guildPointsLost > 0) {
			desc += i18n.t("models:players.leavePVEIslandMalusGuildPoints", {
				lng,
				guildPointsLost: packet.guildPointsLost
			});
		}

		desc += i18n.t("models:players.leavePVEIslandDescEnd", { lng });

		await interaction.channel.send({
			embeds: [
				new CrowniclesEmbed()
					.formatAuthor(i18n.t("models:players.leavePVEIslandTitle", {
						lng,
						pseudo: escapeUsername(interaction.user.displayName)
					}), interaction.user)
					.setDescription(desc)
			]
		});
	}

	@packetHandler(KingChallengeTierReachedPacket)
	async kingChallengeTierReached(context: PacketContext, packet: KingChallengeTierReachedPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const embed = await buildPlayerNotificationEmbed(packet.keycloakId, "king's challenge tier reached", pseudo => i18n.t("notifications:kingChallenge.title", {
			lng,
			count: packet.crossedTiers,
			tier: packet.tier,
			tierCount: KingChallengeConstants.TIER_COUNT,
			pseudo
		}));
		if (!embed) {
			return;
		}

		await interaction.channel.send({
			embeds: [embed.setDescription(StringUtils.joinLines(buildKingChallengeTierReachedLines(packet, lng)))]
		});
	}

	@packetHandler(QuestUpdatedPacket)
	async questUpdated(context: PacketContext, packet: QuestUpdatedPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const embed = await buildPlayerNotificationEmbed(packet.keycloakId, "quest updated", pseudo => i18n.t("notifications:quests.title", {
			lng,
			context: packet.update,
			pseudo
		}));
		if (!embed) {
			return;
		}

		await interaction.channel.send({
			embeds: [
				embed
					.setDescription(buildQuestUpdatedDescription(packet.quest, packet.update, lng))
					.addFields(buildQuestUpdatedFields(packet, lng))
			]
		});
	}

	@packetHandler(PlayerLevelUpPacket)
	async playerLevelUp(context: PacketContext, packet: PlayerLevelUpPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const embed = await buildPlayerNotificationEmbed(packet.keycloakId!, "level up", pseudo => i18n.t("models:players.levelUp.title", {
			lng,
			pseudo
		}));
		if (!embed) {
			return;
		}

		const rewards: {
			[key in keyof Omit<PlayerLevelUpPacket, "level" | "keycloakId" | "discoveredRecipeIds">]: {
				tr: string; replacements?: object;
			}
		} = {
			fightUnlocked: { tr: "fightUnlocked" },
			guildUnlocked: { tr: "guildUnlocked" },
			healthRestored: { tr: "healthRestored" },
			classesTier1Unlocked: {
				tr: "classTier",
				replacements: { tier: 1 }
			},
			classesTier2Unlocked: {
				tr: "classTier",
				replacements: { tier: 2 }
			},
			classesTier3Unlocked: {
				tr: "classTier",
				replacements: { tier: 3 }
			},
			classesTier4Unlocked: {
				tr: "classTier",
				replacements: { tier: 4 }
			},
			classesTier5Unlocked: {
				tr: "classTier",
				replacements: { tier: 5 }
			},
			missionSlotUnlocked: { tr: "newMissionSlot" },
			pveUnlocked: { tr: "pveUnlocked" },
			statsIncreased: { tr: "statsIncreased" }
		};

		let desc = i18n.t("models:players.levelUp.description", {
			lng,
			level: packet.level
		});

		for (const [key, value] of Object.entries(rewards)) {
			if (packet[key as keyof PlayerLevelUpPacket]) {
				desc += `${i18n.t(`models:players.levelUp.rewards.${value.tr}`, {
					lng,
					...value.replacements
				})}\n`;
			}
		}

		if (packet.discoveredRecipes) {
			desc += `\n${buildRecipeDiscoveryMessage(packet.discoveredRecipes, lng)}`;
		}

		embed.setDescription(desc);

		await interaction.channel.send({
			embeds: [embed]
		});
	}

	@packetHandler(RoyalLetterPacket)
	async royalLetter(context: PacketContext, packet: RoyalLetterPacket): Promise<void> {
		const interactionId = context.discord?.interaction;
		const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const embed = await buildPlayerNotificationEmbed(packet.keycloakId, "royal letter", pseudo => i18n.t("notifications:royalMail.title", {
			lng,
			pseudo
		}));
		if (!embed) {
			return;
		}

		const gifts = ([
			"tokens",
			"money",
			"gems"
		] as const)
			.filter(gift => packet[gift] > 0)
			.map(gift => i18n.t(`notifications:royalMail.gift.${gift}`, {
				lng,
				count: packet[gift]
			}));
		embed.setDescription(StringUtils.joinParagraphs([
			i18n.t("notifications:royalMail.progress", {
				lng,
				letter: packet.letter,
				letters: packet.letters
			}),
			i18n.t(`notifications:royalMail.letters.${packet.letter}`, {
				lng,
				fightLevel: FightConstants.REQUIRED_LEVEL,
				guildLevel: GuildConstants.REQUIRED_LEVEL
			}),
			gifts.length > 0 && StringUtils.joinLines([i18n.t("notifications:royalMail.gifts", { lng }), ...gifts]),
			packet.ranking && i18n.t("notifications:royalMail.rank", {
				lng,
				...packet.ranking
			})
		]));
		await interaction.channel.send({ embeds: [embed] });
	}

	@packetHandler(PlayerReceivePetPacket)
	async playerReceivePet(context: PacketContext, packet: PlayerReceivePetPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);

		if (!interaction) {
			return;
		}

		const lng = interaction.userLanguage;
		const descTr = packet.giveInGuild
			? "models:petReceived.genericGiveGuild"
			: packet.giveInPlayerInv
				? "models:petReceived.genericGivePlayer"
				: "models:petReceived.genericGiveNoSlot";

		const embed = new CrowniclesEmbed()
			.formatAuthor(i18n.t("models:petReceived.genericGiveTitle", {
				lng,
				pseudo: escapeUsername(interaction.user.displayName)
			}), interaction.user)
			.setDescription(StringUtils.joinParagraphs([
				i18n.t(descTr, {
					lng,
					pet: DisplayUtils.getPetDisplay(packet.petTypeId, packet.petSex, lng)
				}),
				packet.iridescent && !packet.noRoomInGuild && i18n.t("models:petReceived.iridescent", {
					lng, context: packet.petSex
				})
			]));

		if (packet.noRoomInGuild) {
			embed.setErrorColor();
		}

		await interaction.channel.send({
			embeds: [embed]
		});
	}

	@packetHandler(GiveFoodToGuildPacket)
	async giveFoodToGuild(context: PacketContext, packet: GiveFoodToGuildPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const foodId = PetConstants.PET_FOOD_BY_ID[packet.selectedFoodIndex];
		const lng = interaction!.userLanguage;

		await interaction?.channel.send({
			embeds: [
				new CrowniclesEmbed()
					.formatAuthor(i18n.t("notifications:guildFood.receivedFoodTitle", { lng }), interaction.user)
					.setDescription(
						i18n.t("notifications:guildFood.receivedFoodDescription", {
							lng,
							foodId,
							amount: packet.quantity,
							foodName: i18n.t(`models:foods.${foodId}`, {
								lng,
								count: packet.quantity
							})
						})
					)
			]
		});
	}

	@packetHandler(NoFoodSpaceInGuildPacket)
	async noFoodSpaceInGuild(context: PacketContext, packet: NoFoodSpaceInGuildPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);

		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;

		await interaction.channel.send({
			embeds: [
				new CrowniclesErrorEmbed(
					interaction.user,
					context,
					interaction,
					i18n.t("error:guildFoodStorageFull", {
						lng,
						quantity: packet.quantity,
						food: DisplayUtils.getFoodDisplay(packet.food, packet.quantity, lng, false)
					})
				)
			]
		});
	}
}
