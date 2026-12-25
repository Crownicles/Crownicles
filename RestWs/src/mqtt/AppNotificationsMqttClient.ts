import { MqttTopicUtils } from "../../../Lib/src/utils/MqttTopicUtils";
import { AppNotificationsSerializedPacket } from "../../../Lib/src/packets/notifications/AppNotificationsSerializedPacket";
import { KeycloakUtils } from "../../../Lib/src/keycloak/KeycloakUtils";
import {
	Language, LANGUAGE
} from "../../../Lib/src/Language";
import { CrowniclesLogger } from "../../../Lib/src/logs/CrowniclesLogger";
import { AppNotificationRes } from "../../../WsPackets/src/fromServer/settings/AppNotificationRes";
import {
	keycloakConfig, restWsConfig
} from "../index";
import { forgetDevice } from "../services/PushDeviceRegistry";
import { WebSocketServer } from "../services/WebSocketServer";
import {
	AppNotificationDispatch, dispatchAppNotification
} from "../push/AppNotificationDispatcher";
import { PushServices } from "../push/PushServices";
import { PushResult } from "../push/PushSender";
import { RestWsMqttClient } from "./RestWsMqttClient";
import { resolvePlayerName } from "../packets/fromServer/PlayerDisplay";

async function playerLanguage(keycloakId: string): Promise<Language> {
	const user = await KeycloakUtils.getUserByKeycloakId(keycloakConfig, keycloakId);
	return user.isError ? LANGUAGE.DEFAULT_LANGUAGE : KeycloakUtils.getUserLanguage(user.payload.user);
}

function showLive(keycloakId: string, packet: AppNotificationRes): void {
	WebSocketServer.dispatchPacketsToClient(keycloakId, [
		{
			name: AppNotificationRes.wireName,
			packet
		}
	]);
}

/**
 * Delivers what Core notifies to the app. The session is persistent and the subscription at least once,
 * so notifications published while RestWs restarts are delivered when it is back.
 */
export class AppNotificationsMqttClient extends RestWsMqttClient {
	private readonly dispatch: AppNotificationDispatch;

	public constructor(host: string, pushServices: PushServices) {
		super(host, {
			clientId: MqttTopicUtils.getAppNotificationsConsumerId(restWsConfig.PREFIX),
			clean: false
		});
		this.dispatch = {
			push: (device, message): Promise<PushResult> => pushServices.send(device, message),
			playerName: async (keycloakId): Promise<string | undefined> => await resolvePlayerName(keycloakId) ?? undefined,
			playerLanguage,
			appLanguage: (keycloakId): Language | undefined => WebSocketServer.languageOf(keycloakId),
			isConnected: (keycloakId): boolean => WebSocketServer.isConnected(keycloakId),
			isInForeground: (keycloakId): boolean => WebSocketServer.isInForeground(keycloakId),
			showLive,
			forgetDevice
		};
	}

	onConnect(): void {
		this.subscribeTo(this.mqttClient, MqttTopicUtils.getAppNotificationsTopic(restWsConfig.PREFIX), false, 1);
	}

	async onMessage(message: string): Promise<void> {
		const { deliveries } = JSON.parse(message) as AppNotificationsSerializedPacket;
		CrowniclesLogger.debug("Delivering app notifications", { count: deliveries.length });
		await Promise.all(deliveries.map(delivery => dispatchAppNotification(delivery, this.dispatch)
			.catch(error => CrowniclesLogger.errorWithObj(`Could not deliver a ${delivery.notificationType} app notification`, error))));
	}
}
