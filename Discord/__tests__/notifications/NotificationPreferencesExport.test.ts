import {
	beforeEach, describe, expect, it, vi
} from "vitest";

vi.mock("../../src/bot/CrowniclesShard", async () => (await import("../mocks/DiscordRenderMocks")).shardMock);
vi.mock("../../../Lib/src/keycloak/KeycloakUtils", async () => (await import("../mocks/DiscordRenderMocks")).keycloakUtilsMock);
vi.mock("../../../Lib/src/logs/CrowniclesLogger", async () => (await import("../mocks/DiscordRenderMocks")).loggerMock);
vi.mock("../../src/utils/PacketUtils", () => ({
	PacketUtils: { sendPacketToBackend: vi.fn() }
}));

import { NotificationsConfiguration } from "../../src/database/discord/models/NotificationsConfiguration";
import { answerNotificationPreferencesRequest } from "../../src/notifications/NotificationPreferencesExport";
import { PacketUtils } from "../../src/utils/PacketUtils";
import { DiscordNotificationPreferencesPacket } from "../../../Lib/src/packets/commands/CommandNotificationPreferencesPacket";
import {
	ALL_NOTIFICATION_TYPES, DEFAULT_NOTIFICATION_PREFERENCES
} from "../../../Lib/src/types/NotificationPreferences";
import { CrowniclesLogger } from "../../../Lib/src/logs/CrowniclesLogger";
import { KeycloakUtils } from "../../../Lib/src/keycloak/KeycloakUtils";
import { sentPackets } from "../mocks/DiscordRenderHarness";

const KEYCLOAK_ID = "player-keycloak-id";
const DISCORD_ID = "123456789";
const REQUEST = JSON.stringify({ keycloakId: KEYCLOAK_ID });

/** The settings saved in the Discord database, by the Discord id of their owner. */
const savedConfigurations = new Map<string, NotificationsConfiguration>();

const findOne = vi.spyOn(NotificationsConfiguration, "findOne");
const findOrCreate = vi.spyOn(NotificationsConfiguration, "findOrCreate");

function saveConfiguration(discordId: string, disabled: string[]): void {
	savedConfigurations.set(discordId, Object.fromEntries(ALL_NOTIFICATION_TYPES.map(type => [`${type}Enabled`, !disabled.includes(type)])) as unknown as NotificationsConfiguration);
}

function linkDiscordAccount(discordId?: string): void {
	vi.mocked(KeycloakUtils.getUserByKeycloakId).mockResolvedValueOnce({
		isError: false,
		status: 200,
		payload: {
			user: {
				id: KEYCLOAK_ID, attributes: discordId === undefined ? {} : { discordId: [discordId] }
			}
		}
	} as never);
}

beforeEach(() => {
	savedConfigurations.clear();
	vi.mocked(PacketUtils.sendPacketToBackend).mockClear();
	vi.mocked(CrowniclesLogger.warn).mockClear();
	findOne.mockReset().mockImplementation(options => {
		const { discordId } = options!.where as { discordId: string };
		return Promise.resolve(savedConfigurations.get(discordId) ?? null);
	});
	findOrCreate.mockReset();
});

describe("answer to Core asking for the Discord notification settings of a player", () => {
	it("sends the settings the player chose on Discord", async () => {
		saveConfiguration(DISCORD_ID, ["report"]);
		linkDiscordAccount(DISCORD_ID);
		await answerNotificationPreferencesRequest(REQUEST);

		const [{
			context, packet
		}] = sentPackets(DiscordNotificationPreferencesPacket);
		expect(packet).toEqual({
			keycloakId: KEYCLOAK_ID,
			preferences: {
				...DEFAULT_NOTIFICATION_PREFERENCES, report: false
			}
		});
		expect(context.frontEndOrigin).toBe("discord");
		// The answer comes from the bot: no player is behind it, whose session Core would look for
		expect(context.keycloakId).toBeUndefined();
	});

	it("says there is nothing to share, without creating a row, for a player who never opened the settings", async () => {
		linkDiscordAccount(DISCORD_ID);
		await answerNotificationPreferencesRequest(REQUEST);

		expect(sentPackets().map(({ packet }) => packet)).toEqual([{ keycloakId: KEYCLOAK_ID }]);
		expect(findOrCreate).not.toHaveBeenCalled();
	});

	it.each([
		["has no Discord account", undefined],
		["carries the placeholder id of an account without Discord", "0"]
	])("does not borrow the settings of someone else when the player %s", async (_reason, discordId) => {
		saveConfiguration("0", ["energy"]);
		linkDiscordAccount(discordId);
		await answerNotificationPreferencesRequest(REQUEST);

		expect(sentPackets().map(({ packet }) => packet)).toEqual([{ keycloakId: KEYCLOAK_ID }]);
	});

	it("stays silent when Keycloak cannot tell who the player is, so that Core asks again", async () => {
		vi.mocked(KeycloakUtils.getUserByKeycloakId).mockResolvedValueOnce({
			isError: true, status: 500, payload: {}
		} as never);
		await answerNotificationPreferencesRequest(REQUEST);

		expect(sentPackets()).toEqual([]);
		expect(CrowniclesLogger.warn).toHaveBeenCalledOnce();
	});

	it("ignores a request naming no player", async () => {
		vi.mocked(KeycloakUtils.getUserByKeycloakId).mockClear();
		await answerNotificationPreferencesRequest(JSON.stringify({ keycloakId: 42 }));

		expect(sentPackets()).toEqual([]);
		expect(KeycloakUtils.getUserByKeycloakId).not.toHaveBeenCalled();
	});
});
