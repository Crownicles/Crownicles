import { NotificationSendTypeEnum } from "./NotificationSendType";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import NotificationsConfiguration from "../database/discord/models/NotificationsConfiguration";
import {
	isNotificationType, NotificationPreferences
} from "../../../Lib/src/types/NotificationPreferences";

export const NOTIFICATION_CATEGORIES = {
	ADVENTURE: "adventure",
	GUILD: "guild",
	PET_AND_GARDEN: "petAndGarden"
} as const;

export type NotificationCategory = typeof NOTIFICATION_CATEGORIES[keyof typeof NOTIFICATION_CATEGORIES];

export type NotificationType = {
	category: NotificationCategory;
	emote: string;
	customId: string;
	i18nKey: string;
	value: (notificationsConfiguration: NotificationsConfiguration) => {
		enabled: boolean;
		sendType: NotificationSendTypeEnum;
		channelId?: string;
	};
	setEnabledCallback: (notificationsConfiguration: NotificationsConfiguration, enabled: boolean) => void;
	changeSendTypeCallback: (notificationsConfiguration: NotificationsConfiguration, sendType: NotificationSendTypeEnum, channelId: string) => void;
};

export abstract class NotificationsTypes {
	static REPORT: NotificationType = {
		emote: CrowniclesIcons.notifications.types.report,
		customId: "report",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.report",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.reportEnabled,
			sendType: notificationsConfiguration.reportSendType,
			channelId: notificationsConfiguration.reportChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.reportEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.reportSendType = sendType;
			notificationsConfiguration.reportChannelId = channelId;
		}
	};

	static DAILY_BONUS: NotificationType = {
		emote: CrowniclesIcons.notifications.types.dailyBonus,
		customId: "dailyBonus",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.dailyBonus",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.dailyBonusEnabled,
			sendType: notificationsConfiguration.dailyBonusSendType,
			channelId: notificationsConfiguration.dailyBonusChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.dailyBonusEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.dailyBonusSendType = sendType;
			notificationsConfiguration.dailyBonusChannelId = channelId;
		}
	};

	static ENERGY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.energy,
		customId: "energy",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.energy",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.energyEnabled,
			sendType: notificationsConfiguration.energySendType,
			channelId: notificationsConfiguration.energyChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.energyEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.energySendType = sendType;
			notificationsConfiguration.energyChannelId = channelId;
		}
	};

	static GUILD_DAILY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.guildDaily,
		customId: "guildDaily",
		category: NOTIFICATION_CATEGORIES.GUILD,
		i18nKey: "commands:notifications.types.guildDaily",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.guildDailyEnabled,
			sendType: notificationsConfiguration.guildDailySendType,
			channelId: notificationsConfiguration.guildDailyChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.guildDailyEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.guildDailySendType = sendType;
			notificationsConfiguration.guildDailyChannelId = channelId;
		}
	};

	static GUILD_KICK: NotificationType = {
		emote: CrowniclesIcons.notifications.types.guildKick,
		customId: "guildKick",
		category: NOTIFICATION_CATEGORIES.GUILD,
		i18nKey: "commands:notifications.types.guildKick",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.guildKickEnabled,
			sendType: notificationsConfiguration.guildKickSendType,
			channelId: notificationsConfiguration.guildKickChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.guildKickEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.guildKickSendType = sendType;
			notificationsConfiguration.guildKickChannelId = channelId;
		}
	};

	static GUILD_STATUS_CHANGE: NotificationType = {
		emote: CrowniclesIcons.notifications.types.guildStatusChange,
		customId: "guildStatusChange",
		category: NOTIFICATION_CATEGORIES.GUILD,
		i18nKey: "commands:notifications.types.guildStatusChange",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.guildStatusChangeEnabled,
			sendType: notificationsConfiguration.guildStatusChangeSendType,
			channelId: notificationsConfiguration.guildStatusChangeChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.guildStatusChangeEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.guildStatusChangeSendType = sendType;
			notificationsConfiguration.guildStatusChangeChannelId = channelId;
		}
	};

	static PLAYER_FREED_FROM_JAIL: NotificationType = {
		emote: CrowniclesIcons.notifications.types.playerFreedFromJail,
		customId: "playerFreedFromJail",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.playerFreedFromJail",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.playerFreedFromJailEnabled,
			sendType: notificationsConfiguration.playerFreedFromJailSendType,
			channelId: notificationsConfiguration.playerFreedFromJailChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.playerFreedFromJailEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.playerFreedFromJailSendType = sendType;
			notificationsConfiguration.playerFreedFromJailChannelId = channelId;
		}
	};

	static FIGHT_CHALLENGE: NotificationType = {
		emote: CrowniclesIcons.notifications.types.fightChallenge,
		customId: "fightChallenge",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.fightChallenge",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.fightChallengeEnabled,
			sendType: notificationsConfiguration.fightChallengeSendType,
			channelId: notificationsConfiguration.fightChallengeChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.fightChallengeEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.fightChallengeSendType = sendType;
			notificationsConfiguration.fightChallengeChannelId = channelId;
		}
	};

	static PET_EXPEDITION: NotificationType = {
		emote: CrowniclesIcons.notifications.types.petExpedition,
		customId: "petExpedition",
		category: NOTIFICATION_CATEGORIES.PET_AND_GARDEN,
		i18nKey: "commands:notifications.types.petExpedition",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.petExpeditionEnabled,
			sendType: notificationsConfiguration.petExpeditionSendType,
			channelId: notificationsConfiguration.petExpeditionChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.petExpeditionEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.petExpeditionSendType = sendType;
			notificationsConfiguration.petExpeditionChannelId = channelId;
		}
	};

	static GARDEN_PLANT_READY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.gardenPlantReady,
		customId: "gardenPlantReady",
		category: NOTIFICATION_CATEGORIES.PET_AND_GARDEN,
		i18nKey: "commands:notifications.types.gardenPlantReady",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.gardenPlantReadyEnabled,
			sendType: notificationsConfiguration.gardenPlantReadySendType,
			channelId: notificationsConfiguration.gardenPlantReadyChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.gardenPlantReadyEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.gardenPlantReadySendType = sendType;
			notificationsConfiguration.gardenPlantReadyChannelId = channelId;
		}
	};

	static GARDEN_ALL_PLANTS_READY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.gardenAllPlantsReady,
		customId: "gardenAllPlantsReady",
		category: NOTIFICATION_CATEGORIES.PET_AND_GARDEN,
		i18nKey: "commands:notifications.types.gardenAllPlantsReady",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.gardenAllPlantsReadyEnabled,
			sendType: notificationsConfiguration.gardenAllPlantsReadySendType,
			channelId: notificationsConfiguration.gardenAllPlantsReadyChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.gardenAllPlantsReadyEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.gardenAllPlantsReadySendType = sendType;
			notificationsConfiguration.gardenAllPlantsReadyChannelId = channelId;
		}
	};

	static ROYAL_LETTER: NotificationType = {
		emote: CrowniclesIcons.notifications.types.royalLetter,
		customId: "royalLetter",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.royalLetter",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.royalLetterEnabled,
			sendType: notificationsConfiguration.royalLetterSendType,
			channelId: notificationsConfiguration.royalLetterChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.royalLetterEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.royalLetterSendType = sendType;
			notificationsConfiguration.royalLetterChannelId = channelId;
		}
	};

	static ALTERATIONS_ENDED: NotificationType = {
		emote: CrowniclesIcons.notifications.types.alterationsEnded,
		customId: "alterationsEnded",
		category: NOTIFICATION_CATEGORIES.ADVENTURE,
		i18nKey: "commands:notifications.types.alterationsEnded",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.alterationsEndedEnabled,
			sendType: notificationsConfiguration.alterationsEndedSendType,
			channelId: notificationsConfiguration.alterationsEndedChannelId
		}),
		setEnabledCallback: (notificationsConfiguration, enabled): void => {
			notificationsConfiguration.alterationsEndedEnabled = enabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.alterationsEndedSendType = sendType;
			notificationsConfiguration.alterationsEndedChannelId = channelId;
		}
	};

	static ALL: NotificationType[] = [
		NotificationsTypes.REPORT,
		NotificationsTypes.GUILD_DAILY,
		NotificationsTypes.PLAYER_FREED_FROM_JAIL,
		NotificationsTypes.FIGHT_CHALLENGE,
		NotificationsTypes.GUILD_KICK,
		NotificationsTypes.GUILD_STATUS_CHANGE,
		NotificationsTypes.ENERGY,
		NotificationsTypes.DAILY_BONUS,
		NotificationsTypes.PET_EXPEDITION,
		NotificationsTypes.GARDEN_PLANT_READY,
		NotificationsTypes.GARDEN_ALL_PLANTS_READY,
		NotificationsTypes.ROYAL_LETTER,
		NotificationsTypes.ALTERATIONS_ENDED
	];

	static areAllDisabled(notificationsConfiguration: NotificationsConfiguration): boolean {
		return NotificationsTypes.ALL.every(notificationType => !notificationType.value(notificationsConfiguration).enabled);
	}

	/**
	 * Enable or disable every notification type at once, keeping the send location of each type
	 */
	static setAllEnabled(notificationsConfiguration: NotificationsConfiguration, enabled: boolean): void {
		NotificationsTypes.ALL.forEach(notificationType => notificationType.setEnabledCallback(notificationsConfiguration, enabled));
	}
}

/** Which kinds are on in the player's Discord settings; only on/off is shared, not where Discord sends them. */
export function discordPreferences(configuration: NotificationsConfiguration): NotificationPreferences {
	return Object.fromEntries(NotificationsTypes.ALL
		.filter(type => isNotificationType(type.customId))
		.map(type => [type.customId, type.value(configuration).enabled])) as NotificationPreferences;
}
