import { NotificationSendTypeEnum } from "./NotificationSendType";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import NotificationsConfiguration from "../database/discord/models/NotificationsConfiguration";

export type NotificationType = {
	emote: string;
	customId: string;
	i18nKey: string;
	value: (notificationsConfiguration: NotificationsConfiguration) => {
		enabled: boolean;
		sendType: NotificationSendTypeEnum;
		channelId?: string;
	};
	toggleCallback: (notificationsConfiguration: NotificationsConfiguration) => void;
	changeSendTypeCallback: (notificationsConfiguration: NotificationsConfiguration, sendType: NotificationSendTypeEnum, channelId: string) => void;
};

export abstract class NotificationsTypes {
	static REPORT: NotificationType = {
		emote: CrowniclesIcons.notifications.types.report,
		customId: "report",
		i18nKey: "commands:notifications.types.report",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.reportEnabled,
			sendType: notificationsConfiguration.reportSendType,
			channelId: notificationsConfiguration.reportChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.reportEnabled = !notificationsConfiguration.reportEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.reportSendType = sendType;
			notificationsConfiguration.reportChannelId = channelId;
		}
	};

	static DAILY_BONUS: NotificationType = {
		emote: CrowniclesIcons.notifications.types.dailyBonus,
		customId: "dailyBonus",
		i18nKey: "commands:notifications.types.dailyBonus",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.dailyBonusEnabled,
			sendType: notificationsConfiguration.dailyBonusSendType,
			channelId: notificationsConfiguration.dailyBonusChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.dailyBonusEnabled = !notificationsConfiguration.dailyBonusEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.dailyBonusSendType = sendType;
			notificationsConfiguration.dailyBonusChannelId = channelId;
		}
	};

	static ENERGY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.energy,
		customId: "energy",
		i18nKey: "commands:notifications.types.energy",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.energyEnabled,
			sendType: notificationsConfiguration.energySendType,
			channelId: notificationsConfiguration.energyChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.energyEnabled = !notificationsConfiguration.energyEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.energySendType = sendType;
			notificationsConfiguration.energyChannelId = channelId;
		}
	};

	static GUILD_DAILY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.guildDaily,
		customId: "guildDaily",
		i18nKey: "commands:notifications.types.guildDaily",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.guildDailyEnabled,
			sendType: notificationsConfiguration.guildDailySendType,
			channelId: notificationsConfiguration.guildDailyChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.guildDailyEnabled = !notificationsConfiguration.guildDailyEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.guildDailySendType = sendType;
			notificationsConfiguration.guildDailyChannelId = channelId;
		}
	};

	static GUILD_KICK: NotificationType = {
		emote: CrowniclesIcons.notifications.types.guildKick,
		customId: "guildKick",
		i18nKey: "commands:notifications.types.guildKick",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.guildKickEnabled,
			sendType: notificationsConfiguration.guildKickSendType,
			channelId: notificationsConfiguration.guildKickChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.guildKickEnabled = !notificationsConfiguration.guildKickEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.guildKickSendType = sendType;
			notificationsConfiguration.guildKickChannelId = channelId;
		}
	};

	static GUILD_STATUS_CHANGE: NotificationType = {
		emote: CrowniclesIcons.notifications.types.guildStatusChange,
		customId: "guildStatusChange",
		i18nKey: "commands:notifications.types.guildStatusChange",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.guildStatusChangeEnabled,
			sendType: notificationsConfiguration.guildStatusChangeSendType,
			channelId: notificationsConfiguration.guildStatusChangeChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.guildStatusChangeEnabled = !notificationsConfiguration.guildStatusChangeEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.guildStatusChangeSendType = sendType;
			notificationsConfiguration.guildStatusChangeChannelId = channelId;
		}
	};

	static PLAYER_FREED_FROM_JAIL: NotificationType = {
		emote: CrowniclesIcons.notifications.types.playerFreedFromJail,
		customId: "playerFreedFromJail",
		i18nKey: "commands:notifications.types.playerFreedFromJail",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.playerFreedFromJailEnabled,
			sendType: notificationsConfiguration.playerFreedFromJailSendType,
			channelId: notificationsConfiguration.playerFreedFromJailChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.playerFreedFromJailEnabled = !notificationsConfiguration.playerFreedFromJailEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.playerFreedFromJailSendType = sendType;
			notificationsConfiguration.playerFreedFromJailChannelId = channelId;
		}
	};

	static FIGHT_CHALLENGE: NotificationType = {
		emote: CrowniclesIcons.notifications.types.fightChallenge,
		customId: "fightChallenge",
		i18nKey: "commands:notifications.types.fightChallenge",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.fightChallengeEnabled,
			sendType: notificationsConfiguration.fightChallengeSendType,
			channelId: notificationsConfiguration.fightChallengeChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.fightChallengeEnabled = !notificationsConfiguration.fightChallengeEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.fightChallengeSendType = sendType;
			notificationsConfiguration.fightChallengeChannelId = channelId;
		}
	};

	static PET_EXPEDITION: NotificationType = {
		emote: CrowniclesIcons.notifications.types.petExpedition,
		customId: "petExpedition",
		i18nKey: "commands:notifications.types.petExpedition",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.petExpeditionEnabled,
			sendType: notificationsConfiguration.petExpeditionSendType,
			channelId: notificationsConfiguration.petExpeditionChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.petExpeditionEnabled = !notificationsConfiguration.petExpeditionEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.petExpeditionSendType = sendType;
			notificationsConfiguration.petExpeditionChannelId = channelId;
		}
	};

	static GARDEN_PLANT_READY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.gardenPlantReady,
		customId: "gardenPlantReady",
		i18nKey: "commands:notifications.types.gardenPlantReady",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.gardenPlantReadyEnabled,
			sendType: notificationsConfiguration.gardenPlantReadySendType,
			channelId: notificationsConfiguration.gardenPlantReadyChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.gardenPlantReadyEnabled = !notificationsConfiguration.gardenPlantReadyEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.gardenPlantReadySendType = sendType;
			notificationsConfiguration.gardenPlantReadyChannelId = channelId;
		}
	};

	static GARDEN_ALL_PLANTS_READY: NotificationType = {
		emote: CrowniclesIcons.notifications.types.gardenAllPlantsReady,
		customId: "gardenAllPlantsReady",
		i18nKey: "commands:notifications.types.gardenAllPlantsReady",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.gardenAllPlantsReadyEnabled,
			sendType: notificationsConfiguration.gardenAllPlantsReadySendType,
			channelId: notificationsConfiguration.gardenAllPlantsReadyChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.gardenAllPlantsReadyEnabled = !notificationsConfiguration.gardenAllPlantsReadyEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.gardenAllPlantsReadySendType = sendType;
			notificationsConfiguration.gardenAllPlantsReadyChannelId = channelId;
		}
	};

	static ROYAL_LETTER: NotificationType = {
		emote: CrowniclesIcons.notifications.types.royalLetter,
		customId: "royalLetter",
		i18nKey: "commands:notifications.types.royalLetter",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.royalLetterEnabled,
			sendType: notificationsConfiguration.royalLetterSendType,
			channelId: notificationsConfiguration.royalLetterChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.royalLetterEnabled = !notificationsConfiguration.royalLetterEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.royalLetterSendType = sendType;
			notificationsConfiguration.royalLetterChannelId = channelId;
		}
	};

	static RECOVERED: NotificationType = {
		emote: CrowniclesIcons.notifications.types.recovered,
		customId: "recovered",
		i18nKey: "commands:notifications.types.recovered",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.recoveredEnabled,
			sendType: notificationsConfiguration.recoveredSendType,
			channelId: notificationsConfiguration.recoveredChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.recoveredEnabled = !notificationsConfiguration.recoveredEnabled;
		},
		changeSendTypeCallback: (notificationsConfiguration, sendType, channelId): void => {
			notificationsConfiguration.recoveredSendType = sendType;
			notificationsConfiguration.recoveredChannelId = channelId;
		}
	};

	static ALTERATIONS_ENDED: NotificationType = {
		emote: CrowniclesIcons.notifications.types.alterationsEnded,
		customId: "alterationsEnded",
		i18nKey: "commands:notifications.types.alterationsEnded",
		value: notificationsConfiguration => ({
			enabled: notificationsConfiguration.alterationsEndedEnabled,
			sendType: notificationsConfiguration.alterationsEndedSendType,
			channelId: notificationsConfiguration.alterationsEndedChannelId
		}),
		toggleCallback: (notificationsConfiguration): void => {
			notificationsConfiguration.alterationsEndedEnabled = !notificationsConfiguration.alterationsEndedEnabled;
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
		NotificationsTypes.RECOVERED,
		NotificationsTypes.ALTERATIONS_ENDED
	];
}
