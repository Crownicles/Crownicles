import {
	afterAll, beforeAll, beforeEach, describe, expect, it, vi
} from "vitest";
import { Sequelize } from "sequelize";
import { LANGUAGE } from "../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { AlterationsEndedNotificationPacket } from "../../../Lib/src/packets/notifications/AlterationsEndedNotificationPacket";
import { PlayerRecoveredNotificationPacket } from "../../../Lib/src/packets/notifications/PlayerRecoveredNotificationPacket";
import {
	initModel, NotificationsConfiguration, NotificationsConfigurations
} from "../../src/database/discord/models/NotificationsConfiguration";
import { NotificationsTypes } from "../../src/notifications/NotificationType";
import { NotificationSendTypeEnum } from "../../src/notifications/NotificationSendType";
import { NotificationsHandler } from "../../src/notifications/NotificationsHandler";

const discord = vi.hoisted(() => ({
	send: vi.fn().mockResolvedValue(undefined),
	broadcastEval: vi.fn().mockResolvedValue([true]),
	language: "fr"
}));

vi.mock("../../src/bot/CrowniclesShard", () => ({
	keycloakConfig: {},
	crowniclesClient: {
		users: { fetch: async () => ({
			id: "123", displayAvatarURL: () => "https://example.com/avatar.png", send: discord.send
		}) },
		shard: { broadcastEval: discord.broadcastEval }
	}
}));
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", () => ({
	KeycloakUtils: {
		getUserLanguage: () => discord.language,
		getUserByKeycloakId: async () => ({
			payload: { user: { attributes: { discordId: ["123"], language: [discord.language] } } }
		})
	}
}));
vi.mock("../../src/commands/guild/GuildDailyCommand", () => ({}));

const sequelize = new Sequelize({ dialect: "mariadb", logging: false });
let configuration: NotificationsConfiguration;

beforeAll(() => {
	initModel(sequelize);
});
afterAll(async () => {
	vi.restoreAllMocks();
	await sequelize.close();
});
beforeEach(() => {
	vi.clearAllMocks();
	configuration = NotificationsConfiguration.build({ discordId: "123" });
	vi.spyOn(NotificationsConfigurations, "getOrRegister").mockResolvedValue(configuration);
});

async function notify(...alterationIds: string[]): Promise<void> {
	const packet = new AlterationsEndedNotificationPacket();
	packet.keycloakId = "player";
	packet.alterationIds = alterationIds;
	await NotificationsHandler["_processSingleNotification"]({
		type: AlterationsEndedNotificationPacket.name,
		packet
	});
}

describe("natural alteration end notifications", () => {
	it("uses the same switch and delivery channel for full recovery after a KO", async () => {
		discord.language = LANGUAGE.FRENCH;
		const packet = new PlayerRecoveredNotificationPacket();
		packet.keycloakId = "player";
		const recovery = { type: PlayerRecoveredNotificationPacket.name, packet };
		await NotificationsHandler["_processSingleNotification"](recovery);
		expect(discord.send).not.toHaveBeenCalled();
		expect(discord.broadcastEval).not.toHaveBeenCalled();

		NotificationsTypes.ALTERATIONS_ENDED.setEnabledCallback(configuration, true);
		NotificationsTypes.ALTERATIONS_ENDED.changeSendTypeCallback(configuration, NotificationSendTypeEnum.CHANNEL, "456");
		await NotificationsHandler["_processSingleNotification"](recovery);
		expect(discord.broadcastEval).toHaveBeenCalledOnce();
		const { context } = discord.broadcastEval.mock.calls[0][1];
		expect(context.channel).toBe("456");
		expect(context.embedNotification.embeds[0].data.description).toContain("100 % de votre vie");
		expect(discord.send).not.toHaveBeenCalled();
	});

	it("stays silent until enabled in the notifications menu", async () => {
		expect(NotificationsTypes.ALL).toContain(NotificationsTypes.ALTERATIONS_ENDED);
		await notify("sleeping");
		expect(discord.send).not.toHaveBeenCalled();
		expect(discord.broadcastEval).not.toHaveBeenCalled();
	});

	it.each([
		[LANGUAGE.FRENCH, "Occupé", "Mal aux pieds"],
		[LANGUAGE.ENGLISH, "Busy", "Sore feet"],
		[LANGUAGE.GERMAN, "Beschäftigt", "Schmerzende Füße"],
		[LANGUAGE.SPANISH, "Ocupado", "Dolor de pies"],
		[LANGUAGE.ITALIAN, "Occupato", "Mal di piedi"],
		[LANGUAGE.PORTUGUESE, "Ocupado", "Dor nos pés"]
	])("sends a single DM with both localized names in %s", async (lng, occupied, feetHurt) => {
		discord.language = lng;
		NotificationsTypes.ALTERATIONS_ENDED.setEnabledCallback(configuration, true);
		await notify("occupied", "feetHurt");
		expect(discord.send).toHaveBeenCalledTimes(1);
		const text = discord.send.mock.calls[0][0].embeds[0].data.description;
		expect(text).toContain(`${CrowniclesIcons.effects.occupied} ${occupied}`);
		expect(text).toContain(`${CrowniclesIcons.effects.feetHurt} ${feetHurt}`);
	});

	it.each([["working", "Working"], ["fished", "Fishing"]])("sends %s to the configured channel", async (id, name) => {
		discord.language = LANGUAGE.ENGLISH;
		NotificationsTypes.ALTERATIONS_ENDED.setEnabledCallback(configuration, true);
		NotificationsTypes.ALTERATIONS_ENDED.changeSendTypeCallback(configuration, NotificationSendTypeEnum.CHANNEL, "456");
		await notify(id);
		const { context } = discord.broadcastEval.mock.calls[0][1];
		expect(context.channel).toBe("456");
		expect(context.embedNotification.embeds[0].data.description).toBe(`Ended naturally: **${CrowniclesIcons.effects[id]} ${name}**.`);
		expect(discord.send).not.toHaveBeenCalled();
	});
});
