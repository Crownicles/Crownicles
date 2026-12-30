import { NotificationPacket } from "../../../Lib/src/packets/notifications/NotificationPacket";
import { PacketLike } from "../../../Lib/src/packets/CrowniclesPacket";
import { NotificationsSerializedPacket } from "../../../Lib/src/packets/notifications/NotificationsSerializedPacket";
import {
	AttachmentBuilder,
	BaseGuildTextChannel, TextChannel, User
} from "discord.js";
import { CrowniclesEmbed } from "../messages/CrowniclesEmbed";
import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import { NotificationSendTypeEnum } from "./NotificationSendType";
import {
	crowniclesClient, keycloakConfig
} from "../bot/CrowniclesShard";
import { getMention } from "../../../Lib/src/utils/StringUtils";
import {
	NotificationsTypes, NotificationType
} from "./NotificationType";
import NotificationsConfiguration, { NotificationsConfigurations } from "../database/discord/models/NotificationsConfiguration";
import { ReachDestinationNotificationPacket } from "../../../Lib/src/packets/notifications/ReachDestinationNotificationPacket";
import { KeycloakUtils } from "../../../Lib/src/keycloak/KeycloakUtils";
import { DisplayUtils } from "../utils/DisplayUtils";
import { GuildDailyNotificationPacket } from "../../../Lib/src/packets/notifications/GuildDailyNotificationPacket";
import { getCommandGuildDailyRewardPacketString } from "../commands/guild/GuildDailyCommand";
import { CrowniclesLogger } from "../../../Lib/src/logs/CrowniclesLogger";
import { PlayerFreedFromJailNotificationPacket } from "../../../Lib/src/packets/notifications/PlayerFreedFromJailNotificationPacket";
import { PlayerWasAttackedNotificationPacket } from "../../../Lib/src/packets/notifications/PlayerWasAttackedNotificationPacket";
import { GuildKickNotificationPacket } from "../../../Lib/src/packets/notifications/GuildKickNotificationPacket";
import { GuildStatusChangeNotificationPacket } from "../../../Lib/src/packets/notifications/GuildStatusChangeNotificationPacket";
import { EnergyFullNotificationPacket } from "../../../Lib/src/packets/notifications/EnergyFullNotificationPacket";
import { DailyBonusNotificationPacket } from "../../../Lib/src/packets/notifications/DailyBonusNotificationPacket";
import { ExpeditionFinishedNotificationPacket } from "../../../Lib/src/packets/notifications/ExpeditionFinishedNotificationPacket";
import { GardenPlantReadyNotificationPacket } from "../../../Lib/src/packets/notifications/GardenPlantReadyNotificationPacket";
import { GardenAllPlantsReadyNotificationPacket } from "../../../Lib/src/packets/notifications/GardenAllPlantsReadyNotificationPacket";
import { RoyalLetterNotificationPacket } from "../../../Lib/src/packets/notifications/RoyalLetterNotificationPacket";
import { PlayerRecoveredNotificationPacket } from "../../../Lib/src/packets/notifications/PlayerRecoveredNotificationPacket";
import { AlterationsEndedNotificationPacket } from "../../../Lib/src/packets/notifications/AlterationsEndedNotificationPacket";
import { GDPRExportCompleteNotificationPacket } from "../../../Lib/src/packets/notifications/GDPRExportCompleteNotificationPacket";
import { SexTypeShort } from "../../../Lib/src/constants/StringConstants";
import { ZipArchive } from "archiver";
import { DiscordConstants } from "../DiscordConstants";
import { formatDefenderAffection } from "../utils/FightAffectionDisplayUtils";

/**
 * Create a ZIP buffer from CSV files
 */
async function createGDPRZipBuffer(csvFiles: Record<string, string>): Promise<Buffer> {
	const archive = new ZipArchive({ zlib: { level: DiscordConstants.GDPR_EXPORT.ZIP_COMPRESSION_LEVEL } });
	const chunks: Buffer[] = [];

	archive.on("data", (chunk: Buffer) => chunks.push(chunk));

	const archivePromise = new Promise<Buffer>((resolve, reject) => {
		archive.on("end", () => resolve(Buffer.concat(chunks)));
		archive.on("error", reject);
	});

	for (const [filename, content] of Object.entries(csvFiles)) {
		archive.append(content, { name: filename });
	}

	await archive.finalize();

	const zipBuffer = await archivePromise;
	const fileSizeMB = zipBuffer.length / DiscordConstants.GDPR_EXPORT.BYTES_PER_MB;
	const maxFileSizeMB = DiscordConstants.GDPR_EXPORT.MAX_FILE_SIZE_MB;

	if (fileSizeMB > maxFileSizeMB) {
		throw new Error(`Export too large (${fileSizeMB.toFixed(1)} MB > ${maxFileSizeMB} MB limit)`);
	}

	return zipBuffer;
}

/**
 * Send a GDPR error embed to a user
 */
async function sendGDPRErrorEmbed(user: User, lng: Language, errorMessage: string): Promise<void> {
	const errorEmbed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("notifications:gdprExport.title", { lng }), user)
		.setDescription(i18n.t("notifications:gdprExport.error", {
			lng,
			error: errorMessage
		}));

	await user.send({ embeds: [errorEmbed] }).catch(e => {
		CrowniclesLogger.errorWithObj(`Failed to send GDPR error DM to user ${user.id}`, e);
	});
}

type NotificationContentBuilder<T extends NotificationPacket> = (packet: T, lng: Language) => string | Promise<string>;

type StandardNotification = {
	type: NotificationType;
	getContent: NotificationContentBuilder<NotificationPacket>;
};

function standardNotification<T extends NotificationPacket>(
	Packet: PacketLike<T>,
	type: NotificationType,
	getContent: NotificationContentBuilder<T>
): [string, StandardNotification] {
	return [
		Packet.name,
		{
			type,
			getContent: (packet, lng) => getContent(packet as T, lng)
		}
	];
}

function getGuildStatusKey(packet: GuildStatusChangeNotificationPacket): "becomeChief" | "becomeElder" | "becomeMember" {
	if (packet.becomeChief) {
		return "becomeChief";
	}
	return packet.becomeElder ? "becomeElder" : "becomeMember";
}

/**
 * Notifications sent where the player chose to receive them, by the name of their packet
 */
const STANDARD_NOTIFICATIONS: ReadonlyMap<string, StandardNotification> = new Map([
	standardNotification(ReachDestinationNotificationPacket, NotificationsTypes.REPORT, (packet, lng) => i18n.t("bot:notificationReachDestination", {
		lng,
		destination: DisplayUtils.getMapLocationDisplay(packet.mapType, packet.mapId, lng)
	})),
	standardNotification(DailyBonusNotificationPacket, NotificationsTypes.DAILY_BONUS, (_packet, lng) => i18n.t("bot:notificationDailyBonus", {
		lng
	})),
	standardNotification(EnergyFullNotificationPacket, NotificationsTypes.ENERGY, (_packet, lng) => i18n.t("bot:notificationEnergyFull", {
		lng
	})),
	standardNotification(GuildDailyNotificationPacket, NotificationsTypes.GUILD_DAILY, async (packet, lng) => i18n.t("bot:notificationGuildDaily", {
		lng,
		pseudo: await DisplayUtils.getEscapedUsername(packet.keycloakIdOfExecutor, lng),
		rewards: getCommandGuildDailyRewardPacketString(packet.reward, lng)
	})),
	standardNotification(GuildKickNotificationPacket, NotificationsTypes.GUILD_KICK, async (packet, lng) => i18n.t("bot:notificationGuildKick", {
		lng,
		pseudo: await DisplayUtils.getEscapedUsername(packet.keycloakIdOfExecutor, lng),
		guildName: packet.guildName
	})),
	standardNotification(GuildStatusChangeNotificationPacket, NotificationsTypes.GUILD_STATUS_CHANGE, (packet, lng) => i18n.t(`bot:notificationGuildStatusChange.${getGuildStatusKey(packet)}`, {
		lng,
		guildName: packet.guildName
	})),
	standardNotification(PlayerFreedFromJailNotificationPacket, NotificationsTypes.PLAYER_FREED_FROM_JAIL, async (packet, lng) => i18n.t("notifications:playerFreedFromJail.description", {
		lng,
		freedByPlayer: await DisplayUtils.getEscapedUsername(packet.freedByPlayerKeycloakId, lng)
	})),
	standardNotification(PlayerWasAttackedNotificationPacket, NotificationsTypes.FIGHT_CHALLENGE, async (packet, lng) => i18n.t("notifications:fightChallenge.description", {
		lng,
		attackerPseudo: await DisplayUtils.getEscapedUsername(packet.attackedByPlayerKeycloakId, lng)
	}) + formatDefenderAffection(packet.defenderAffection, lng)),
	standardNotification(ExpeditionFinishedNotificationPacket, NotificationsTypes.PET_EXPEDITION, (packet, lng) => {
		const petIcon = DisplayUtils.getPetIcon(packet.petId, packet.petSex as SexTypeShort);
		const petName = DisplayUtils.getPetNicknameOrTypeName(packet.petNickname ?? null, packet.petId, packet.petSex as SexTypeShort, lng);
		return i18n.t("bot:notificationPetExpedition", {
			lng,
			petDisplay: `${petIcon} **${petName}**`
		});
	}),
	standardNotification(GardenPlantReadyNotificationPacket, NotificationsTypes.GARDEN_PLANT_READY, (packet, lng) => i18n.t("bot:notificationGardenPlantReady", {
		lng,
		count: packet.plantIds.length,
		plants: packet.plantIds.map(plantId => DisplayUtils.getPlantDisplay(plantId, lng)).join(", ")
	})),
	standardNotification(GardenAllPlantsReadyNotificationPacket, NotificationsTypes.GARDEN_ALL_PLANTS_READY, (_packet, lng) => i18n.t("bot:notificationGardenAllPlantsReady", { lng })),
	standardNotification(RoyalLetterNotificationPacket, NotificationsTypes.ROYAL_LETTER, (_packet, lng) => i18n.t("bot:notificationRoyalLetter", { lng })),
	standardNotification(PlayerRecoveredNotificationPacket, NotificationsTypes.ALTERATIONS_ENDED, (_packet, lng) => i18n.t("bot:notificationRecovered", { lng })),
	standardNotification(AlterationsEndedNotificationPacket, NotificationsTypes.ALTERATIONS_ENDED, (packet, lng) => i18n.t("bot:notificationAlterationsEnded", {
		lng,
		alterations: packet.alterationIds.map(affectionId => i18n.t("models:alterations.nameWithEmote", {
			lng, affectionId
		})).join(", ")
	}))
]);

export abstract class NotificationsHandler {
	/**
	 * This function is called to send a batch of notifications
	 * @param notificationSerializedPacket
	 */
	static sendNotifications(notificationSerializedPacket: NotificationsSerializedPacket): void {
		for (const notification of notificationSerializedPacket.notifications) {
			this._processSingleNotification(notification)
				.catch(error => {
					CrowniclesLogger.error(`Failed to process notification: ${error}`);
				});
		}
	}

	private static async _processSingleNotification(notification: NotificationsSerializedPacket["notifications"][0]): Promise<void> {
		const keycloakId = notification.packet.keycloakId;

		const getUser = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, keycloakId);

		if (getUser.isError || !getUser.payload.user.attributes.discordId || getUser.payload.user.attributes.discordId[0] === "0") {
			throw `Keycloak user with id ${keycloakId} not found or missing discordId`;
		}
		const discordId = getUser.payload.user.attributes.discordId[0];
		const lng = getUser.payload.user.attributes.language[0] as Language;

		if (notification.type === GDPRExportCompleteNotificationPacket.name) {
			// GDPR export is handled separately - send DM directly with ZIP attachment
			const gdprDiscordUser = await crowniclesClient.users.fetch(discordId);
			await NotificationsHandler.handleGDPRExportComplete(gdprDiscordUser, notification.packet as GDPRExportCompleteNotificationPacket, lng);
			return;
		}

		const standard = STANDARD_NOTIFICATIONS.get(notification.type);
		if (!standard) {
			throw `Unknown notification type: ${notification.type}`;
		}
		const notificationContent = await standard.getContent(notification.packet, lng);

		const discordUser = await crowniclesClient.users.fetch(discordId);
		await NotificationsHandler.sendNotification(
			discordUser,
			await NotificationsConfigurations.getOrRegister(discordId),
			standard.type,
			i18n.t(notificationContent, { lng }),
			lng
		);
	}

	/**
	 * This function is called to send a notification to a user
	 * @param user
	 * @param notificationConfiguration
	 * @param notificationType
	 * @param content
	 * @param lng
	 */
	static async sendNotification(
		user: User,
		notificationConfiguration: NotificationsConfiguration,
		notificationType: NotificationType,
		content: string,
		lng: Language
	): Promise<void> {
		const notificationTypeValue = notificationType.value(notificationConfiguration);

		if (!notificationTypeValue.enabled) {
			return;
		}

		switch (notificationTypeValue.sendType) {
			case NotificationSendTypeEnum.DM:
				await NotificationsHandler.sendDmNotification(user, content, lng);
				break;
			case NotificationSendTypeEnum.CHANNEL:
				await this.sendChannelNotification(user, notificationConfiguration, notificationType, content, lng);
				break;
			default:
				throw `Unknown sendLocation: ${notificationTypeValue.sendType}`;
		}
	}

	/**
	 * This function is called to get the notification embed
	 * @param user
	 * @param content
	 * @param lng
	 */
	private static getNotificationEmbed(user: User, content: string, lng: Language): CrowniclesEmbed {
		return new CrowniclesEmbed()
			.formatAuthor(i18n.t("bot:notificationTitle", { lng }), user)
			.setDescription(content)
			.setFooter({ text: i18n.t("bot:notificationFooter", { lng }) });
	}

	/**
	 * This function is called to send a DM notification to a user
	 * @param user
	 * @param content
	 * @param lng
	 */
	static async sendDmNotification(user: User, content: string, lng: Language): Promise<void> {
		const embed = NotificationsHandler.getNotificationEmbed(user, content, lng);
		await user.send({ embeds: [embed] })
			.catch(e => {
				if (e.toString()
					.includes("DiscordAPIError[50007]")) {
					CrowniclesLogger.debug(`Failed to send DM notification to user ${user.id}`, e);
				}
				else {
					CrowniclesLogger.errorWithObj(`Failed to send DM notification to user ${user.id}`, e);
				}
			});
	}

	/**
	 * This function is called to verify if the bot has access to a channel
	 * @param user
	 * @param notificationConfiguration
	 * @param notificationType
	 * @param content
	 * @param lng
	 */
	static async sendChannelNotification(user: User, notificationConfiguration: NotificationsConfiguration, notificationType: NotificationType, content: string, lng: Language): Promise<void> {
		const embed = NotificationsHandler.getNotificationEmbed(user, content, lng);

		const notificationTypeValue = notificationType.value(notificationConfiguration);

		const shard = crowniclesClient.shard;
		const channelId = notificationTypeValue.channelId;
		const channelAccess = !shard || !channelId
			? []
			: await shard.broadcastEval((client, context) =>
				client.channels.fetch(context.channel)
					.then(channel => {
						if ((<BaseGuildTextChannel>channel).guild.shardId === client.shard?.ids[0]) {
							(<TextChannel>channel).send(context.embedNotification);
							return true;
						}
						return false;
					})
					.catch(() => false), {
				context: {
					channel: channelId,
					embedNotification: {
						content: getMention(user.id),
						embeds: [embed]
					}
				}
			});

		if (!channelAccess.includes(true)) {
			notificationType.changeSendTypeCallback(notificationConfiguration, NotificationSendTypeEnum.DM, "");
			await notificationConfiguration.save();

			await NotificationsHandler.sendDmNotification(user, `${content}\n\n${i18n.t("bot:notificationsNoChannelAccess", { lng })}`, lng);
		}
	}

	/**
	 * Handle GDPR export completion notification
	 * Creates a ZIP file from CSV files and sends it as a DM attachment
	 * @param user The Discord user to send the export to
	 * @param packet The GDPR export completion packet
	 * @param lng The user's language
	 */
	private static async handleGDPRExportComplete(
		user: User,
		packet: GDPRExportCompleteNotificationPacket,
		lng: Language
	): Promise<void> {
		if (packet.error) {
			await sendGDPRErrorEmbed(user, lng, packet.error);
			return;
		}

		try {
			const zipBuffer = await createGDPRZipBuffer(packet.csvFiles);

			const fileName = i18n.t("notifications:gdprExport.fileName", {
				lng,
				anonymizedId: packet.anonymizedPlayerId
			});

			const successEmbed = new CrowniclesEmbed()
				.formatAuthor(i18n.t("notifications:gdprExport.title", { lng }), user)
				.setDescription(i18n.t("notifications:gdprExport.success", {
					lng,
					anonymizedId: packet.anonymizedPlayerId,
					fileCount: Object.keys(packet.csvFiles).length
				}));

			await user.send({
				embeds: [successEmbed],
				files: [new AttachmentBuilder(zipBuffer, { name: fileName })]
			});

			CrowniclesLogger.info(`GDPR export DM sent to user ${user.id} for player ${packet.anonymizedPlayerId}`);
		}
		catch (error) {
			CrowniclesLogger.errorWithObj(`Failed to create or send GDPR export ZIP to user ${user.id}`, error);
			await sendGDPRErrorEmbed(user, lng, error instanceof Error ? error.message : "Failed to create ZIP file");
		}
	}
}
