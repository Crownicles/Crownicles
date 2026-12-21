import { ICommand } from "../ICommand";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import i18n from "../../translations/i18n";
import {
	NotificationsConfiguration, NotificationsConfigurations
} from "../../database/discord/models/NotificationsConfiguration";
import {
	ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MessageComponentInteraction, MessageFlags,
	SeparatorBuilder, SectionBuilder, SeparatorSpacingSize, TextDisplayBuilder
} from "discord.js";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import {
	NOTIFICATION_CATEGORIES, NotificationCategory, NotificationsTypes, NotificationType
} from "../../notifications/NotificationType";
import { NotificationSendTypeEnum } from "../../notifications/NotificationSendType";
import { getChannelMention } from "../../../../Lib/src/utils/StringUtils";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { Language } from "../../../../Lib/src/Language";

const currentCollectors = new Map<string, () => void>();

/**
 * Last click being processed for each player, across all their /notifications messages
 */
const pendingClicks = new Map<string, Promise<void>>();

const CUSTOM_IDS = {
	TOGGLE_ALL: "toggleAll",
	CATEGORY_PREFIX: "category:",
	TYPE_PREFIX: "type:"
} as const;

/**
 * What a notification does: the button of each notification shows it and switches to the next one
 */
const DELIVERIES = {
	DM: "dm",
	HERE: "here",
	ELSEWHERE: "elsewhere",
	OFF: "off"
} as const;

type Delivery = typeof DELIVERIES[keyof typeof DELIVERIES];

const NEXT_DELIVERY: Record<Delivery, Delivery> = {
	dm: DELIVERIES.HERE,
	here: DELIVERIES.OFF,
	elsewhere: DELIVERIES.HERE,
	off: DELIVERIES.DM
};

const DELIVERY_EMOJIS: Record<Delivery, string> = {
	dm: CrowniclesIcons.notifications.sendLocation,
	here: CrowniclesIcons.notifications.here,
	elsewhere: CrowniclesIcons.notifications.here,
	off: CrowniclesIcons.notifications.disableAll
};

type NotificationsView = {
	configuration: NotificationsConfiguration;
	category: NotificationCategory;
	channelId: string;
	lng: Language;

	/**
	 * The collector ended: nothing listens to the buttons anymore
	 */
	ended: boolean;
};

function getDelivery(type: NotificationType, view: NotificationsView): Delivery {
	const value = type.value(view.configuration);
	if (!value.enabled) {
		return DELIVERIES.OFF;
	}
	if (value.sendType === NotificationSendTypeEnum.DM) {
		return DELIVERIES.DM;
	}
	return value.channelId === view.channelId ? DELIVERIES.HERE : DELIVERIES.ELSEWHERE;
}

function setDelivery(type: NotificationType, delivery: Delivery, view: NotificationsView): void {
	type.setEnabledCallback(view.configuration, delivery !== DELIVERIES.OFF);
	if (delivery !== DELIVERIES.OFF) {
		type.changeSendTypeCallback(view.configuration, delivery === DELIVERIES.DM ? NotificationSendTypeEnum.DM : NotificationSendTypeEnum.CHANNEL, view.channelId);
	}
}

function getTypeSection(type: NotificationType, view: NotificationsView): SectionBuilder {
	const delivery = getDelivery(type, view);
	const value = type.value(view.configuration);
	const name = i18n.t(type.i18nKey, { lng: view.lng });

	// The button cannot mention a channel, so the text does it
	const text = delivery === DELIVERIES.ELSEWHERE && value.channelId
		? i18n.t("commands:notifications.typeElsewhere", {
			lng: view.lng, emote: type.emote, name, channel: getChannelMention(value.channelId)
		})
		: i18n.t("commands:notifications.type", {
			lng: view.lng, emote: type.emote, name
		});

	return new SectionBuilder()
		.addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
		.setButtonAccessory(new ButtonBuilder()
			.setCustomId(`${CUSTOM_IDS.TYPE_PREFIX}${type.customId}`)
			.setEmoji(DELIVERY_EMOJIS[delivery])
			.setLabel(i18n.t(`commands:notifications.deliveries.${delivery}`, { lng: view.lng }))
			.setStyle(delivery === DELIVERIES.OFF ? ButtonStyle.Secondary : ButtonStyle.Success)
			.setDisabled(view.ended));
}

function getCategoryRow(view: NotificationsView): ActionRowBuilder<ButtonBuilder> {
	return new ActionRowBuilder<ButtonBuilder>().addComponents(Object.values(NOTIFICATION_CATEGORIES).map(category => new ButtonBuilder()
		.setCustomId(`${CUSTOM_IDS.CATEGORY_PREFIX}${category}`)
		.setLabel(i18n.t(`commands:notifications.categories.${category}`, { lng: view.lng }))
		.setStyle(category === view.category ? ButtonStyle.Primary : ButtonStyle.Secondary)
		.setDisabled(view.ended)));
}

function getContainer(view: NotificationsView): ContainerBuilder {
	const { lng } = view;
	const allTypesDisabled = NotificationsTypes.areAllDisabled(view.configuration);
	const separator = (): SeparatorBuilder => new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small);

	return new ContainerBuilder()
		.addTextDisplayComponents(new TextDisplayBuilder().setContent(i18n.t("commands:notifications.title", { lng })))
		.addActionRowComponents(getCategoryRow(view))
		.addSeparatorComponents(separator())
		.addSectionComponents(NotificationsTypes.ALL
			.filter(type => type.category === view.category)
			.map(type => getTypeSection(type, view)))
		.addSeparatorComponents(separator())
		.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder()
			.setEmoji(allTypesDisabled ? CrowniclesIcons.notifications.enableAll : CrowniclesIcons.notifications.disableAll)
			.setCustomId(CUSTOM_IDS.TOGGLE_ALL)
			.setLabel(i18n.t(allTypesDisabled ? "commands:notifications.enableAll" : "commands:notifications.disableAll", { lng }))
			.setStyle(ButtonStyle.Secondary)
			.setDisabled(view.ended)));
}

/**
 * Write a change to the settings. The change is chosen from what the message showed when the player clicked
 */
async function saveChange(view: NotificationsView, change: () => void): Promise<void> {
	// Another /notifications message may have written since this one was loaded, and save() only writes what differs from the instance
	await view.configuration.reload();
	change();
	await view.configuration.save();
}

/**
 * What a click does, decided right away from what the message showed when the player clicked
 */
function getClickAction(customId: string, view: NotificationsView): () => Promise<void> {
	const category = Object.values(NOTIFICATION_CATEGORIES).find(category => customId === `${CUSTOM_IDS.CATEGORY_PREFIX}${category}`);
	if (category) {
		return (): Promise<void> => {
			view.category = category;
			return Promise.resolve();
		};
	}

	if (customId === CUSTOM_IDS.TOGGLE_ALL) {
		const enable = NotificationsTypes.areAllDisabled(view.configuration);
		return () => saveChange(view, () => NotificationsTypes.setAllEnabled(view.configuration, enable));
	}

	const type = NotificationsTypes.ALL.find(type => customId === `${CUSTOM_IDS.TYPE_PREFIX}${type.customId}`);
	if (type) {
		const delivery = NEXT_DELIVERY[getDelivery(type, view)];
		return () => saveChange(view, () => setDelivery(type, delivery, view));
	}
	return (): Promise<void> => Promise.resolve();
}

/**
 * Run the tasks of a player one after the other: they share the settings, and reloading them during a save loses its changes
 */
function enqueue(userId: string, task: () => Promise<void>): Promise<void> {
	const run = (pendingClicks.get(userId) ?? Promise.resolve()).then(task);
	const settled: Promise<void> = run
		.catch(() => undefined) // The caller gets the error through run, the next task runs anyway
		.then(() => {
			if (pendingClicks.get(userId) === settled) {
				pendingClicks.delete(userId);
			}
		});
	pendingClicks.set(userId, settled);
	return run;
}

async function handleClick(componentInteraction: MessageComponentInteraction, view: NotificationsView): Promise<void> {
	const action = getClickAction(componentInteraction.customId, view);

	// Saving may outlast the few seconds Discord leaves to acknowledge a click, so it does not wait for its turn
	const acknowledgement = componentInteraction.deferUpdate();
	await Promise.all([
		acknowledgement,
		enqueue(componentInteraction.user.id, async () => {
			await acknowledgement;
			await action();
			await componentInteraction.editReply({ components: [getContainer(view)] });
		})
	]);
}

async function getPacket(interaction: CrowniclesInteraction): Promise<null> {
	const view: NotificationsView = {
		configuration: await NotificationsConfigurations.getOrRegister(interaction.user.id),
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		channelId: interaction.channel.id,
		lng: interaction.userLanguage,
		ended: false
	};

	currentCollectors.get(interaction.user.id)?.();

	const msg = await interaction.replyWithMessage({
		components: [getContainer(view)],
		flags: MessageFlags.IsComponentsV2
	});
	if (!msg) {
		return null;
	}

	const collector = msg.createMessageComponentCollector({ time: Constants.MESSAGES.COLLECTOR_TIME });
	const stopCollector = (): void => collector.stop();
	currentCollectors.set(interaction.user.id, stopCollector);

	collector.on("collect", async (componentInteraction: MessageComponentInteraction) => {
		if (componentInteraction.user.id !== interaction.user.id) {
			await sendInteractionNotForYou(componentInteraction.user, componentInteraction, view.lng);
			return;
		}

		await handleClick(componentInteraction, view);
	});

	collector.on("end", async () => {
		if (currentCollectors.get(interaction.user.id) === stopCollector) {
			currentCollectors.delete(interaction.user.id);
		}
		view.ended = true;

		// After the clicks still being saved, whose edits would otherwise land last
		await enqueue(interaction.user.id, async () => {
			await msg.edit({ components: [getContainer(view)] });
		});
	});

	return null;
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("notifications"),
	getPacket,
	mainGuildCommand: false
};
