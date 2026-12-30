import {
	describe, expect, it
} from "vitest";
import { NotificationsTypes } from "../../src/notifications/NotificationType";
import { NotificationSendTypeEnum } from "../../src/notifications/NotificationSendType";
import NotificationsConfiguration from "../../src/database/discord/models/NotificationsConfiguration";
import { DiscordConstants } from "../../src/DiscordConstants";

function configurationOfEveryType(): NotificationsConfiguration {
	return Object.fromEntries(NotificationsTypes.ALL.flatMap(type => [
		[`${type.customId}Enabled`, false],
		[`${type.customId}SendType`, NotificationSendTypeEnum.DM],
		[`${type.customId}ChannelId`, undefined]
	])) as NotificationsConfiguration;
}

describe("notification types", () => {
	it("leaves room for the back option in the notification selector", () => {
		expect(NotificationsTypes.ALL.length + 1).toBeLessThanOrEqual(DiscordConstants.MAX_SELECT_MENU_OPTIONS);
	});

	it.each(NotificationsTypes.ALL.map(type => [type.customId, type] as const))("%s reads and changes only its own settings", (_customId, type) => {
		const configuration = configurationOfEveryType();
		type.setEnabledCallback(configuration, true);
		type.changeSendTypeCallback(configuration, NotificationSendTypeEnum.CHANNEL, "channel");

		expect(type.value(configuration)).toEqual({
			enabled: true, sendType: NotificationSendTypeEnum.CHANNEL, channelId: "channel"
		});
		for (const other of NotificationsTypes.ALL.filter(otherType => otherType !== type)) {
			expect(other.value(configuration)).toEqual({
				enabled: false, sendType: NotificationSendTypeEnum.DM, channelId: undefined
			});
		}
	});
});
