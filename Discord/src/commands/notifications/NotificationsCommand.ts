import { ICommand } from "../ICommand";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	NotificationsConfiguration,
	NotificationsConfigurations
} from "../../database/discord/models/NotificationsConfiguration";
import {
	ActionRowBuilder,
	ButtonBuilder,
	ButtonInteraction, ButtonStyle, Message, StringSelectMenuBuilder,
	StringSelectMenuInteraction, StringSelectMenuOptionBuilder, User
} from "discord.js";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { Language } from "../../../../Lib/src/Language";
import i18n from "../../translations/i18n";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { NotificationsTypes } from "../../notifications/NotificationType";
import {
	NotificationSendType,
	NotificationSendTypeEnum
} from "../../notifications/NotificationSendType";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import {
	NotificationsConstantsClass
} from "../../../../Lib/src/constants/NotificationsConstants";
import { disableRows } from "../../utils/DiscordCollectorUtils";

/**
 * Map of the current notification configuration collectors
 *
 * Key: Discord user ID
 * Value: [Date of expiration of the collector, function to stop the collector]
 */
// eslint bug here, it considers that "Date, " is a function name

const currentCollectors = new Map<string, () => void>();

function clearCurrentCollector(userId: string): void {
	const currentCollector = currentCollectors.get(userId);
	if (currentCollector) {
		currentCollector();
	}
}

const forceStopReason = "force";

async function getPacket(interaction: CrowniclesInteraction): Promise<null> {
	const notificationsConfiguration = await NotificationsConfigurations.getOrRegister(interaction.user.id);

	await mainPage(interaction, notificationsConfiguration, interaction.userLanguage);

	return null;
}

async function mainPage(interaction: CrowniclesInteraction | ButtonInteraction | StringSelectMenuInteraction, notificationsConfiguration: NotificationsConfiguration, lng: Language): Promise<void> {
	clearCurrentCollector(interaction.user.id);

	// Build the rows and buttons
	const chooseEnabledCustomId = "chooseEnabled";
	const chooseSendTypeCustomId = "chooseSendType";
	const toggleAllCustomId = "toggleAll";
	const chooseEnabledEmoji = CrowniclesIcons.notifications.bell;
	const chooseSendTypeEmoji = CrowniclesIcons.notifications.sendLocation;

	const row = new ActionRowBuilder<ButtonBuilder>();
	row.addComponents(new ButtonBuilder()
		.setEmoji(chooseEnabledEmoji)
		.setCustomId(chooseEnabledCustomId)
		.setLabel(i18n.t("commands:notifications.enableDisable", { lng }))
		.setStyle(ButtonStyle.Secondary));
	const allTypesDisabled = NotificationsTypes.areAllDisabled(notificationsConfiguration);
	row.addComponents(new ButtonBuilder()
		.setEmoji(allTypesDisabled ? CrowniclesIcons.notifications.enableAll : CrowniclesIcons.notifications.disableAll)
		.setCustomId(toggleAllCustomId)
		.setLabel(i18n.t(allTypesDisabled ? "commands:notifications.enableAll" : "commands:notifications.disableAll", { lng }))
		.setStyle(ButtonStyle.Secondary));
	if (!allTypesDisabled) {
		row.addComponents(new ButtonBuilder()
			.setEmoji(chooseSendTypeEmoji)
			.setCustomId(chooseSendTypeCustomId)
			.setLabel(i18n.t("commands:notifications.sendLocation", { lng }))
			.setStyle(ButtonStyle.Secondary));
	}

	// Build and send the message
	const messageOptions = {
		embeds: [getNotificationsEmbed(notificationsConfiguration, interaction.user, lng)],
		components: [row]
	};
	let msg: Message | null | undefined;
	if (interaction.isStringSelectMenu() || interaction.isButton()) {
		// Click on Buttons/Menu
		msg = (await interaction.update({
			...messageOptions,
			withResponse: true
		})).resource?.message;
	}
	else {
		msg = await interaction.replyWithMessage(messageOptions);
	}

	if (!msg) {
		return;
	}

	// Create the collector
	const buttonCollector = msg.createMessageComponentCollector({
		time: Constants.MESSAGES.COLLECTOR_TIME
	});

	buttonCollector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		currentCollectors.set(interaction.user.id, (): void => buttonCollector.stop());
		if (buttonInteraction.user.id !== interaction.user.id) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}

		if (buttonInteraction.customId === chooseEnabledCustomId) {
			buttonCollector.stop(forceStopReason);
			await chooseEnabled(buttonInteraction, notificationsConfiguration, lng);
			return;
		}

		if (buttonInteraction.customId === chooseSendTypeCustomId) {
			buttonCollector.stop(forceStopReason);
			await chooseSendType(buttonInteraction, notificationsConfiguration, lng);
			return;
		}

		if (buttonInteraction.customId === toggleAllCustomId) {
			buttonCollector.stop(forceStopReason);

			// Another /notifications message may have written since this one was loaded, and save() only writes what differs from the instance
			await notificationsConfiguration.reload();

			// allTypesDisabled, not the reloaded state: the click does what the button showed
			NotificationsTypes.setAllEnabled(notificationsConfiguration, allTypesDisabled);
			await notificationsConfiguration.save();
			await mainPage(buttonInteraction, notificationsConfiguration, lng);
		}
	});

	buttonCollector.on("end", async (_, reason) => {
		currentCollectors.delete(interaction.user.id);

		if (reason !== forceStopReason) {
			disableRows([row]);

			await msg.edit({ components: [row] });
		}
	});
}

function getSettingsRows(notificationsConfiguration: NotificationsConfiguration, keepOnlyEnabled: boolean, lng: Language): ActionRowBuilder<StringSelectMenuBuilder>[] {
	const notificationsOptions: StringSelectMenuOptionBuilder[] = [];

	NotificationsTypes.ALL.forEach(notificationType => {
		if (keepOnlyEnabled && !notificationType.value(notificationsConfiguration).enabled) {
			return;
		}
		notificationsOptions.push(
			new StringSelectMenuOptionBuilder()
				.setLabel(i18n.t(notificationType.i18nKey, { lng }))
				.setEmoji(notificationType.emote)
				.setValue(notificationType.customId)
		);
	});

	notificationsOptions.push(
		new StringSelectMenuOptionBuilder()
			.setLabel(i18n.t("commands:notifications.back", { lng }))
			.setEmoji(CrowniclesIcons.notifications.back)
			.setValue(NotificationsConstantsClass.MENU_IDS.BACK)
	);

	const rowNotificationsSelectionMenu = new StringSelectMenuBuilder()
		.setCustomId(NotificationsConstantsClass.MENU_IDS.NOTIFICATIONS_SELECTION)
		.setPlaceholder(i18n.t("commands:notifications.selectPlaceholder", { lng }))
		.addOptions(notificationsOptions);

	const rowNotifications = new ActionRowBuilder<StringSelectMenuBuilder>()
		.addComponents(rowNotificationsSelectionMenu);

	return [rowNotifications];
}


async function chooseEnabled(buttonInteraction: ButtonInteraction, notificationsConfiguration: NotificationsConfiguration, lng: Language): Promise<void> {
	clearCurrentCollector(buttonInteraction.user.id);

	// Build the menu
	const menu = getSettingsRows(notificationsConfiguration, false, lng);

	// Build and send the message
	const embed = getNotificationsEmbed(notificationsConfiguration, buttonInteraction.user, lng, i18n.t("commands:notifications.footerEnableDisable", { lng }));
	const msg = await buttonInteraction.update({
		embeds: [embed], components: menu
	});

	// Create the collector
	const menuCollector = msg.createMessageComponentCollector({
		filter: menuInteraction => menuInteraction.customId === NotificationsConstantsClass.MENU_IDS.NOTIFICATIONS_SELECTION,
		time: Constants.MESSAGES.COLLECTOR_TIME
	});
	currentCollectors.set(buttonInteraction.user.id, (): void => menuCollector.stop());

	menuCollector.on("collect", async (collectorMenuInteraction: StringSelectMenuInteraction) => {
		if (collectorMenuInteraction.user.id !== buttonInteraction.user.id) {
			await sendInteractionNotForYou(collectorMenuInteraction.user, collectorMenuInteraction, lng);
			return;
		}

		if (collectorMenuInteraction.values[0] === NotificationsConstantsClass.MENU_IDS.BACK) {
			menuCollector.stop(forceStopReason);
			await mainPage(collectorMenuInteraction, notificationsConfiguration, lng);
			return;
		}
		const notificationType = NotificationsTypes.ALL.find(notificationType => notificationType.customId === collectorMenuInteraction.values[0]);
		if (notificationType) {
			notificationType.setEnabledCallback(notificationsConfiguration, !notificationType.value(notificationsConfiguration).enabled);
			await notificationsConfiguration.save();
			const embed = getNotificationsEmbed(notificationsConfiguration, collectorMenuInteraction.user, lng, i18n.t("commands:notifications.footerEnableDisable", { lng }));
			await collectorMenuInteraction.update({
				embeds: [embed],
				components: menu
			});
		}
	});

	menuCollector.on("end", async (_, reason) => {
		currentCollectors.delete(buttonInteraction.user.id);

		await notificationsConfiguration.save();

		if (reason !== forceStopReason) {
			// Disable menu instead of removing components
			disableRows(menu);

			await msg.edit({ components: menu });
		}
	});
}

async function chooseSendType(buttonInteraction: ButtonInteraction, notificationsConfiguration: NotificationsConfiguration, lng: Language): Promise<void> {
	clearCurrentCollector(buttonInteraction.user.id);

	// Build the menu
	const menu = getSettingsRows(notificationsConfiguration, false, lng);

	// Build and send the message
	const embed = getNotificationsEmbed(notificationsConfiguration, buttonInteraction.user, lng, i18n.t("commands:notifications.footerSendLocation", { lng }));
	const msg = await buttonInteraction.update({
		embeds: [embed], components: menu
	});

	// Create the collector
	const menuCollector = msg.createMessageComponentCollector({
		filter: menuInteraction => menuInteraction.customId === NotificationsConstantsClass.MENU_IDS.NOTIFICATIONS_SELECTION,
		time: Constants.MESSAGES.COLLECTOR_TIME
	});
	currentCollectors.set(buttonInteraction.user.id, (): void => menuCollector.stop());

	menuCollector.on("collect", async (collectorMenuInteraction: StringSelectMenuInteraction) => {
		if (buttonInteraction.user.id !== collectorMenuInteraction.user.id) {
			await sendInteractionNotForYou(collectorMenuInteraction.user, collectorMenuInteraction, lng);
			return;
		}

		if (collectorMenuInteraction.values[0] === NotificationsConstantsClass.MENU_IDS.BACK) {
			menuCollector.stop(forceStopReason);
			await mainPage(collectorMenuInteraction, notificationsConfiguration, lng);
			return;
		}

		const notificationType = NotificationsTypes.ALL.find(notificationType => notificationType.customId === collectorMenuInteraction.values[0]);
		if (notificationType) {
			notificationType.changeSendTypeCallback(
				notificationsConfiguration,
				(notificationType.value(notificationsConfiguration).sendType + 1) % (Object.keys(NotificationSendTypeEnum).length / 2),
				buttonInteraction.channelId
			);
			await notificationsConfiguration.save();

			const embed = getNotificationsEmbed(notificationsConfiguration, collectorMenuInteraction.user, lng, i18n.t("commands:notifications.footerSendLocation", { lng }));
			await collectorMenuInteraction.update({
				embeds: [embed],
				components: menu
			});
		}
	});

	menuCollector.on("end", async (_, reason) => {
		currentCollectors.delete(buttonInteraction.user.id);
		await notificationsConfiguration.save();

		if (reason !== forceStopReason) {
			// Disable menu instead of removing components
			disableRows(menu);

			await msg.edit({ components: menu });
		}
	});
}
function getNotificationsEmbed(notificationsConfiguration: NotificationsConfiguration, user: User, lng: Language, footer?: string): CrowniclesEmbed {
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:notifications.embedTitle", { lng }), user);

	NotificationsTypes.ALL.forEach(notificationType => {
		const notificationTypeValue = notificationType.value(notificationsConfiguration);
		const sendLocation = NotificationSendType.toString(
			notificationTypeValue.sendType,
			lng,
			notificationTypeValue.channelId
		);

		let fieldValue = `**${i18n.t("commands:notifications.enabledField", { lng })}** `
			+ `${notificationTypeValue.enabled ? CrowniclesIcons.collectors.accept : CrowniclesIcons.collectors.refuse}`;

		if (notificationTypeValue.enabled) {
			fieldValue += `\n**${i18n.t("commands:notifications.sendLocationField", { lng })}** ${sendLocation}`;
		}

		embed.addFields({
			name: `${notificationType.emote} __${i18n.t(notificationType.i18nKey, { lng })}__`,
			value: fieldValue,
			inline: true
		});
	});

	if (footer) {
		embed.setFooter({ text: footer });
	}

	return embed;
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("notifications"),
	getPacket,
	mainGuildCommand: false
};
