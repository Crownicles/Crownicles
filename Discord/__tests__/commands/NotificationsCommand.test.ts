import {
	beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);

import { Sequelize } from "sequelize";
import { ReactionCollector } from "discord.js";
import {
	initModel, NotificationsConfiguration, NotificationsConfigurations
} from "../../src/database/discord/models/NotificationsConfiguration";
import { NotificationsTypes } from "../../src/notifications/NotificationType";
import { NotificationSendTypeEnum } from "../../src/notifications/NotificationSendType";
import { commandInfo } from "../../src/commands/notifications/NotificationsCommand";
import { CrowniclesInteraction } from "../../src/messages/CrowniclesInteraction";
import {
	clickOn, componentsOf, fakeClick, FakeClick, fakeCommand, lastMessage, RenderedMessage, setupRendering
} from "../mocks/DiscordRenderHarness";
import { fakeCollectorMessage } from "../bot/fakeCollectorMessage";

beforeAll(() => {
	// The model is only built in memory: the instance never connects to the database
	initModel(new Sequelize({ dialect: "mariadb" }));
	setupRendering();
});

function newConfiguration(): NotificationsConfiguration {
	const configuration = NotificationsConfiguration.build({ discordId: "discord-id" });
	vi.spyOn(configuration, "save").mockResolvedValue(configuration);
	vi.spyOn(configuration, "reload").mockResolvedValue(configuration);
	return configuration;
}

/**
 * Click whose update displays a new page with its own collectors, as discord.js does with `withResponse`
 */
function pageClick(click: FakeClick, collectors: ReactionCollector[]): FakeClick {
	click.update = (payload: unknown): Promise<never> => {
		click.messages.push({
			method: "update", payload
		});
		return Promise.resolve({ resource: { message: fakeCollectorMessage(collectors) } } as never);
	};
	return click;
}

function buttonIds(message: RenderedMessage): (string | undefined)[] {
	return componentsOf(message).map(component => component.custom_id);
}

describe("NotificationsTypes.setAllEnabled", () => {
	it("switches every notification type and keeps where each one is sent", () => {
		const configuration = newConfiguration();
		NotificationsTypes.ENERGY.changeSendTypeCallback(configuration, NotificationSendTypeEnum.CHANNEL, "channel-id");
		NotificationsTypes.REPORT.setEnabledCallback(configuration, false);
		const sendLocations = NotificationsTypes.ALL.map(type => ({
			sendType: type.value(configuration).sendType, channelId: type.value(configuration).channelId
		}));

		NotificationsTypes.setAllEnabled(configuration, false);
		expect(NotificationsTypes.ALL.map(type => type.value(configuration).enabled)).toEqual(NotificationsTypes.ALL.map(() => false));
		expect(NotificationsTypes.areAllDisabled(configuration)).toBe(true);

		NotificationsTypes.setAllEnabled(configuration, true);
		expect(NotificationsTypes.ALL.map(type => type.value(configuration).enabled)).toEqual(NotificationsTypes.ALL.map(() => true));
		expect(NotificationsTypes.areAllDisabled(configuration)).toBe(false);

		expect(NotificationsTypes.ALL.map(type => ({
			sendType: type.value(configuration).sendType, channelId: type.value(configuration).channelId
		}))).toEqual(sendLocations);
	});
});

describe("/notifications toggle all button", () => {
	it("disables every notification at once, then enables them all again", async () => {
		const configuration = newConfiguration();
		vi.spyOn(NotificationsConfigurations, "getOrRegister").mockResolvedValue(configuration);
		const command = fakeCommand("Owner");

		// The fake implements the members of CrowniclesInteraction the command calls, not the whole discord.js class
		await commandInfo.getPacket(command.interaction as unknown as CrowniclesInteraction, command.context.keycloakId);
		const mainPage = lastMessage(command.interaction);
		expect(buttonIds(mainPage)).toEqual(["chooseEnabled", "toggleAll", "chooseSendType"]);
		expect(componentsOf(mainPage)[1].label).toBe("Tout désactiver");

		const collectors: ReactionCollector[] = [];
		const disableClick = pageClick(fakeClick(command.interaction.user, "toggleAll"), collectors);
		await clickOn(command.interaction.collectors[0], disableClick);

		expect(NotificationsTypes.areAllDisabled(configuration)).toBe(true);
		expect(configuration.save).toHaveBeenCalledTimes(1);
		const disabledPage = lastMessage(disableClick);
		expect(buttonIds(disabledPage)).toEqual(["chooseEnabled", "toggleAll"]);
		expect(componentsOf(disabledPage)[1].label).toBe("Tout activer");

		const enableClick = pageClick(fakeClick(command.interaction.user, "toggleAll"), collectors);
		await clickOn(collectors[0], enableClick);

		expect(NotificationsTypes.ALL.every(type => type.value(configuration).enabled)).toBe(true);
		expect(configuration.save).toHaveBeenCalledTimes(2);
		expect(componentsOf(lastMessage(enableClick))[1].label).toBe("Tout désactiver");
	});

	it("also writes a type that another message enabled after this one was loaded", async () => {
		const configuration = newConfiguration();
		configuration.set({ reportEnabled: false }, { raw: true });
		vi.spyOn(NotificationsConfigurations, "getOrRegister").mockResolvedValue(configuration);
		const command = fakeCommand("Owner");
		await commandInfo.getPacket(command.interaction as unknown as CrowniclesInteraction, command.context.keycloakId);

		// The database now has the report enabled: reload reads it back without marking it as changed
		vi.spyOn(configuration, "reload").mockImplementation(() => {
			configuration.set({ reportEnabled: true }, { raw: true });
			return Promise.resolve(configuration);
		});
		let writtenColumns: string[] = [];
		vi.spyOn(configuration, "save").mockImplementation(() => {
			writtenColumns = configuration.changed() || [];
			return Promise.resolve(configuration);
		});

		await clickOn(command.interaction.collectors[0], pageClick(fakeClick(command.interaction.user, "toggleAll"), []));

		expect(writtenColumns).toContain("reportEnabled");
		expect(NotificationsTypes.areAllDisabled(configuration)).toBe(true);
	});
});
