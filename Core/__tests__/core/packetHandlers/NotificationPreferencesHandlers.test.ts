import {
	afterEach, beforeEach, describe, expect, it, vi
} from "vitest";
import {
	APP_KEYCLOAK_ID, dispatch
} from "./PacketDispatchFixture";
import { AppTables } from "./AppTablesFixture";
import "../../../src/core/packetHandlers/handlers/NotificationPreferencesHandlers";
import {
	CommandNotificationPreferenceSetReq,
	CommandNotificationPreferencesReq,
	CommandNotificationPreferencesRes,
	DiscordNotificationPreferencesPacket
} from "../../../../Lib/src/packets/commands/CommandNotificationPreferencesPacket";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	DEFAULT_NOTIFICATION_PREFERENCES, NOTIFICATION_TYPES, NotificationPreferences
} from "../../../../Lib/src/types/NotificationPreferences";
import { LANGUAGE } from "../../../../Lib/src/Language";

const DISCORD_CONTEXT: PacketContext = {
	frontEndOrigin: "discord",
	frontEndSubOrigin: "system",
	discord: {
		user: "user", interaction: "interaction", channel: "channel", language: LANGUAGE.FRENCH, shardId: 0
	}
};
const DISCORD_CHOICES: NotificationPreferences = {
	...DEFAULT_NOTIFICATION_PREFERENCES, report: false, energy: false
};

function settings(preferences: NotificationPreferences): CommandNotificationPreferencesRes {
	return makePacket(CommandNotificationPreferencesRes, { preferences });
}

describe("notification settings of the app", () => {
	let tables: AppTables;

	beforeEach(() => {
		tables = new AppTables();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("read by the app", () => {
		it("starts from every notification wanted, and asks Discord for its settings", async () => {
			const response = await dispatch(CommandNotificationPreferencesReq);

			expect(response).toEqual([settings(DEFAULT_NOTIFICATION_PREFERENCES)]);
			expect(tables.discordRequests()).toEqual([{ keycloakId: APP_KEYCLOAK_ID }]);
		});

		it("asks Discord again while it has not answered, and no more once it did", async () => {
			tables.givePreferences({ discordPending: true });
			await dispatch(CommandNotificationPreferencesReq);
			expect(tables.discordRequests()).toHaveLength(1);

			tables.givePreferences({
				...DISCORD_CHOICES, discordPending: false
			});
			const response = await dispatch(CommandNotificationPreferencesReq);

			expect(response).toEqual([settings(DISCORD_CHOICES)]);
			expect(tables.discordRequests()).toHaveLength(1);
		});
	});

	describe("changed in the app", () => {
		it("turns one kind off, and leaves the others alone", async () => {
			const response = await dispatch(CommandNotificationPreferenceSetReq, {
				type: NOTIFICATION_TYPES.ENERGY, enabled: false
			});

			expect(response).toEqual([
				settings({
					...DEFAULT_NOTIFICATION_PREFERENCES, energy: false
				})
			]);
		});

		it.each([
			["a column which is no notification", {
				type: "discordPending", enabled: false
			}],
			["a value which is not a boolean", {
				type: NOTIFICATION_TYPES.ENERGY, enabled: "no"
			}]
		])("refuses %s, and writes nothing", async (_reason, fields) => {
			const response = await dispatch(CommandNotificationPreferenceSetReq, fields);

			expect(response).toEqual([makePacket(ErrorInternalPacket, { reason: "Invalid notification preference" })]);
			expect(tables.preferences.size).toBe(0);
		});
	});

	describe("answered by Discord", () => {
		it("fills the settings with the ones of Discord and tells the app", async () => {
			tables.givePreferences({ discordPending: true });

			const response = await dispatch(DiscordNotificationPreferencesPacket, {
				keycloakId: APP_KEYCLOAK_ID, preferences: DISCORD_CHOICES
			}, DISCORD_CONTEXT);

			expect(response).toEqual([]);
			expect(tables.preferences.get(APP_KEYCLOAK_ID)).toMatchObject({
				...DISCORD_CHOICES, discordPending: false
			});
			expect(tables.sentToTheApp()).toEqual([
				{
					keycloakId: APP_KEYCLOAK_ID,
					packets: [
						{
							name: "CommandNotificationPreferencesRes", packet: { preferences: DISCORD_CHOICES }
						}
					]
				}
			]);
		});

		it("never overrides a choice made in the app in the meantime", async () => {
			await dispatch(CommandNotificationPreferenceSetReq, {
				type: NOTIFICATION_TYPES.GUILD_KICK, enabled: false
			});

			await dispatch(DiscordNotificationPreferencesPacket, {
				keycloakId: APP_KEYCLOAK_ID, preferences: DISCORD_CHOICES
			}, DISCORD_CONTEXT);

			expect(tables.preferences.get(APP_KEYCLOAK_ID)).toMatchObject({
				report: true, energy: true, guildKick: false
			});
			expect(tables.sentToTheApp()).toEqual([]);
		});

		it.each([
			["no settings, for a player without a Discord account", undefined],
			["no object", "everything"],
			["incomplete settings", { report: false }],
			["settings which are not booleans", {
				...DISCORD_CHOICES, energy: 0
			}]
		])("keeps the defaults and stops asking when it sends %s", async (_reason, preferences) => {
			tables.givePreferences({ discordPending: true });

			await dispatch(DiscordNotificationPreferencesPacket, {
				keycloakId: APP_KEYCLOAK_ID, preferences
			}, DISCORD_CONTEXT);

			expect(tables.preferences.get(APP_KEYCLOAK_ID)).toMatchObject({
				...DEFAULT_NOTIFICATION_PREFERENCES, discordPending: false
			});
			expect(tables.sentToTheApp()).toEqual([]);
		});

		it("ignores the packet when the app sends it: a player must not set the settings of another", async () => {
			tables.givePreferences({ discordPending: true });

			await dispatch(DiscordNotificationPreferencesPacket, {
				keycloakId: APP_KEYCLOAK_ID, preferences: DISCORD_CHOICES
			});

			expect(tables.preferences.get(APP_KEYCLOAK_ID)).toMatchObject({
				...DEFAULT_NOTIFICATION_PREFERENCES, discordPending: true
			});
		});
	});
});
