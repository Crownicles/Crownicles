import { vi } from "vitest";
import { APP_KEYCLOAK_ID } from "./PacketDispatchFixture";
import { AppNotificationPreference } from "../../../src/core/database/game/models/AppNotificationPreference";
import { AppPushDevice } from "../../../src/core/database/game/models/AppPushDevice";
import { mqttClient } from "../../../src/mqttClient";
import {
	DEFAULT_NOTIFICATION_PREFERENCES, NotificationPreferences
} from "../../../../Lib/src/types/NotificationPreferences";

type PreferenceRow = NotificationPreferences & {
	keycloakId: string;
	discordPending: boolean;
};

type DeviceRow = Pick<AppPushDevice, "token" | "keycloakId" | "platform" | "sandbox" | "language">;

function matches(row: object, where: object): boolean {
	return Object.entries(where).every(([column, value]) => row[column as keyof typeof row] === value);
}

/** The tables of the app kept in memory, with what Core publishes to the fronts: create it in a `beforeEach`. */
export class AppTables {
	readonly preferences = new Map<string, PreferenceRow>();

	readonly devices = new Map<string, DeviceRow>();

	private readonly published: {
		topic: string; message: string;
	}[] = [];

	constructor() {
		vi.spyOn(mqttClient, "publish").mockImplementation(((topic: string, message: string) => {
			this.published.push({
				topic, message
			});
			return mqttClient;
		}) as typeof mqttClient.publish);
		this.stubPreferences();
		vi.spyOn(AppPushDevice, "upsert").mockImplementation(values => {
			const device = values as unknown as DeviceRow;
			this.devices.set(device.token, device);
			return Promise.resolve([device as AppPushDevice, null]);
		});
		vi.spyOn(AppPushDevice, "destroy").mockImplementation(options => {
			const removed = [...this.devices.values()].filter(row => matches(row, options!.where!));
			removed.forEach(row => this.devices.delete(row.token));
			return Promise.resolve(removed.length);
		});
	}

	givePreferences(values: Partial<PreferenceRow>): void {
		this.preferences.set(APP_KEYCLOAK_ID, {
			...DEFAULT_NOTIFICATION_PREFERENCES, keycloakId: APP_KEYCLOAK_ID, discordPending: false, ...values
		});
	}

	discordRequests(): unknown[] {
		return this.published.filter(({ topic }) => topic.endsWith("discord_notification_preferences_request"))
			.map(({ message }) => JSON.parse(message) as unknown);
	}

	sentToTheApp(): {
		keycloakId: string; packets: unknown[];
	}[] {
		return this.published.map(({ message }) => JSON.parse(message) as {
			context?: {
				keycloakId: string; webSocket?: object;
			}; packets: unknown[];
		})
			.flatMap(({
				context, packets
			}) => (context?.webSocket
				? [
					{
						keycloakId: context.keycloakId, packets
					}
				]
				: []));
	}

	private stubPreferences(): void {
		vi.spyOn(AppNotificationPreference, "findOrCreate").mockImplementation(options => {
			const {
				keycloakId
			} = options.where as { keycloakId: string };
			const existing = this.preferences.get(keycloakId);
			const row = existing ?? options.defaults as unknown as PreferenceRow;
			this.preferences.set(keycloakId, row);
			return Promise.resolve([row as unknown as AppNotificationPreference, !existing]);
		});
		vi.spyOn(AppNotificationPreference, "update").mockImplementation((values, options) => {
			const updated = [...this.preferences.values()].filter(row => matches(row, options.where!));
			updated.forEach(row => Object.assign(row, values));
			return Promise.resolve([updated.length]);
		});
		vi.spyOn(AppNotificationPreference, "findOne").mockImplementation(options =>
			Promise.resolve([...this.preferences.values()].find(row => matches(row, options!.where!)) as unknown as AppNotificationPreference));
	}
}
