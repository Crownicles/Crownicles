import {
	beforeAll, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);

import { Sequelize } from "sequelize";
import { MessageFlags } from "discord.js";
import {
	initModel, NotificationsConfiguration, NotificationsConfigurations
} from "../../src/database/discord/models/NotificationsConfiguration";
import { NotificationsTypes } from "../../src/notifications/NotificationType";
import { NotificationSendTypeEnum } from "../../src/notifications/NotificationSendType";
import { commandInfo } from "../../src/commands/notifications/NotificationsCommand";
import { CrowniclesInteraction } from "../../src/messages/CrowniclesInteraction";
import {
	clickOn, componentsOf, fakeClick, fakeCommand, FakeCommand, lastMessage, renderedText, RenderedMessage, setupRendering
} from "../mocks/DiscordRenderHarness";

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

async function openNotifications(configuration: NotificationsConfiguration): Promise<FakeCommand> {
	vi.spyOn(NotificationsConfigurations, "getOrRegister").mockResolvedValue(configuration);
	const command = fakeCommand("Owner");
	Object.assign(command.interaction.channel, { id: "here" });

	// The fake implements the members of CrowniclesInteraction the command calls, not the whole discord.js class
	await commandInfo.getPacket(command.interaction as unknown as CrowniclesInteraction, command.context.keycloakId);
	return command;
}

async function answer(command: FakeCommand, customId: string): Promise<RenderedMessage> {
	const click = fakeClick(command.interaction.user, customId);
	await clickOn(command.interaction.collectors[0], click);
	return lastMessage(click);
}

function labelOf(message: RenderedMessage, customId: string): string | undefined {
	return componentsOf(message).find(component => component.custom_id === customId)?.label;
}

function idsOf(message: RenderedMessage): (string | undefined)[] {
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

describe("/notifications screen", () => {
	it("shows one button per notification of the category, telling where it is sent", async () => {
		const configuration = newConfiguration();
		NotificationsTypes.setAllEnabled(configuration, true);
		NotificationsTypes.ENERGY.changeSendTypeCallback(configuration, NotificationSendTypeEnum.CHANNEL, "here");
		NotificationsTypes.REPORT.changeSendTypeCallback(configuration, NotificationSendTypeEnum.CHANNEL, "elsewhere");
		NotificationsTypes.DAILY_BONUS.setEnabledCallback(configuration, false);

		const message = lastMessage((await openNotifications(configuration)).interaction);

		expect((message.payload as { flags: number }).flags).toBe(MessageFlags.IsComponentsV2);
		expect(idsOf(message)).not.toContain("type:guildKick");
		expect(labelOf(message, "type:energy")).toBe("Ce salon");
		expect(labelOf(message, "type:report")).toBe("Autre salon");
		expect(renderedText(message)).toContain("<#elsewhere>");
		expect(labelOf(message, "type:dailyBonus")).toBe("Désactivée");
		expect(labelOf(message, "type:fightChallenge")).toBe("Message privé");
	});

	it("switches a notification from direct message to this channel, then off, then back", async () => {
		const configuration = newConfiguration();
		NotificationsTypes.setAllEnabled(configuration, true);
		const command = await openNotifications(configuration);

		expect(labelOf(await answer(command, "type:energy"), "type:energy")).toBe("Ce salon");
		expect(NotificationsTypes.ENERGY.value(configuration)).toMatchObject({
			sendType: NotificationSendTypeEnum.CHANNEL, channelId: "here"
		});
		expect(labelOf(await answer(command, "type:energy"), "type:energy")).toBe("Désactivée");
		expect(NotificationsTypes.ENERGY.value(configuration).enabled).toBe(false);
		expect(labelOf(await answer(command, "type:energy"), "type:energy")).toBe("Message privé");
		expect(configuration.save).toHaveBeenCalledTimes(3);
	});

	it("shows another category without saving anything", async () => {
		const configuration = newConfiguration();
		const command = await openNotifications(configuration);

		const message = await answer(command, "category:guild");

		expect(idsOf(message)).toContain("type:guildKick");
		expect(idsOf(message)).not.toContain("type:energy");
		expect(configuration.save).not.toHaveBeenCalled();
	});

	it("disables every notification at once, then enables them all again", async () => {
		const configuration = newConfiguration();
		NotificationsTypes.setAllEnabled(configuration, true);
		const command = await openNotifications(configuration);

		expect(labelOf(await answer(command, "toggleAll"), "toggleAll")).toBe("Tout activer");
		expect(NotificationsTypes.areAllDisabled(configuration)).toBe(true);

		await answer(command, "toggleAll");
		expect(NotificationsTypes.ALL.every(type => type.value(configuration).enabled)).toBe(true);
	});

	it("acknowledges the click before saving, which may outlast the delay Discord leaves", async () => {
		const configuration = newConfiguration();
		const command = await openNotifications(configuration);
		const click = fakeClick(command.interaction.user, "toggleAll");
		let acknowledgedWhenSaving = false;
		vi.spyOn(configuration, "save").mockImplementation(() => {
			acknowledgedWhenSaving = click.deferred;
			return Promise.resolve(configuration);
		});

		await clickOn(command.interaction.collectors[0], click);

		expect(acknowledgedWhenSaving).toBe(true);
		expect(click.messages.map(message => message.method)).toEqual(["editReply"]);
	});

	/**
	 * Keep every save pending until the test releases it
	 */
	function holdSaves(configuration: NotificationsConfiguration): (() => void)[] {
		const releases: (() => void)[] = [];
		vi.spyOn(configuration, "save").mockImplementation(() => new Promise(resolveSave => {
			releases.push(() => resolveSave(configuration));
		}));
		return releases;
	}

	const nextTick = (): Promise<void> => new Promise(resolveTick => setTimeout(resolveTick, 0));

	it("processes overlapping clicks one after the other", async () => {
		const configuration = newConfiguration();
		NotificationsTypes.setAllEnabled(configuration, true);
		const command = await openNotifications(configuration);
		const releases = holdSaves(configuration);
		const first = fakeClick(command.interaction.user, "type:energy");
		const second = fakeClick(command.interaction.user, "type:report");

		await clickOn(command.interaction.collectors[0], first);
		await clickOn(command.interaction.collectors[0], second);

		// The second click is acknowledged but does not reload the settings while the first one saves them
		expect(second.deferred).toBe(true);
		expect(configuration.reload).toHaveBeenCalledOnce();

		releases[0]();
		await nextTick();
		expect(configuration.reload).toHaveBeenCalledTimes(2);
		releases[1]();
		await nextTick();

		expect(labelOf(lastMessage(second), "type:energy")).toBe("Ce salon");
		expect(labelOf(lastMessage(second), "type:report")).toBe("Ce salon");
	});

	it("leaves the buttons disabled when the collector ends during a save", async () => {
		const configuration = newConfiguration();
		const command = await openNotifications(configuration);
		const releases = holdSaves(configuration);
		const click = fakeClick(command.interaction.user, "toggleAll");

		await clickOn(command.interaction.collectors[0], click);
		command.interaction.collectors[0].stop();
		releases[0]();
		await nextTick();

		const messages = [click.messages.at(-1), command.interaction.messages.at(-1)] as RenderedMessage[];
		for (const message of messages) {
			expect(componentsOf(message).every(component => component.disabled)).toBe(true);
		}
		expect(command.interaction.messages.at(-1)?.method).toBe("message.edit");
	});

	it("also writes a type that another message enabled after this one was loaded", async () => {
		const configuration = newConfiguration();
		NotificationsTypes.setAllEnabled(configuration, true);
		configuration.set({ reportEnabled: false }, { raw: true });
		const command = await openNotifications(configuration);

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

		await answer(command, "toggleAll");

		expect(writtenColumns).toContain("reportEnabled");
		expect(NotificationsTypes.areAllDisabled(configuration)).toBe(true);
	});
});
