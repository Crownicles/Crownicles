import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { botConfig } from "../../bootstrap";
import { mqttClient } from "../../mqttClient";
import { AnnouncementPacket } from "../../../../Lib/src/packets/announcements/AnnouncementPacket";
import { NotificationPacket } from "../../../../Lib/src/packets/notifications/NotificationPacket";
import { NotificationsSerializedPacket } from "../../../../Lib/src/packets/notifications/NotificationsSerializedPacket";
import { PlayerDeathPacket } from "../../../../Lib/src/packets/events/PlayerDeathPacket";
import { PlayerDebtRepayablePacket } from "../../../../Lib/src/packets/events/PlayerDebtRepayablePacket";
import {
	CommandReportBigEventFightResultRes, CommandReportBigEventResultRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerHealthAffectedPacket } from "../../../../Lib/src/packets/events/PlayerHealthAffectedPacket";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { ALTERATION_END_CAUSES } from "../../../../Lib/src/constants/AlterationConstants";
import { MqttTopicUtils } from "../../../../Lib/src/utils/MqttTopicUtils";
import { DiscordNotificationPreferencesRequest } from "../../../../Lib/src/types/NotificationPreferences";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { ErrorInternalPacket } from "../../../../Lib/src/packets/commands/ErrorPacket";
import { scheduleAfterCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import { publishAppNotifications } from "../bot/AppNotifications";

export type InternalErrorDetails = {

	/**
	 * The caught exception, when the failure comes from one
	 */
	cause?: unknown;

	/**
	 * Identifiers pinpointing the failure. Logged server-side only: the reason is echoed in a public
	 * Discord message, so nothing identifying a player may travel with it.
	 */
	context?: Record<string, unknown>;
};

export abstract class PacketUtils {
	static webSocketContextForPlayer(context: PacketContext, keycloakId: string): PacketContext {
		return {
			frontEndOrigin: context.frontEndOrigin, frontEndSubOrigin: context.frontEndSubOrigin, keycloakId, webSocket: {}
		};
	}

	/**
	 * Report a failure the player can do nothing about. The reason describes what went wrong and is shown to the
	 * player so they can write a useful bug report, while the caught exception is only logged server-side (CWE-209).
	 * @param response
	 * @param reason
	 * @param details Server-side only information about the failure
	 */
	static pushInternalError(response: CrowniclesPacket[], reason: string, details: InternalErrorDetails = {}): void {
		if (details.cause === undefined) {
			CrowniclesLogger.error(reason, details.context);
		}
		else {
			CrowniclesLogger.errorWithObj(reason, {
				cause: details.cause,
				...details.context
			});
		}
		response.push(makePacket(ErrorInternalPacket, { reason }));
	}

	/**
	 * Packets explaining what an action did to the debt or alterations of the player (an end by a cure, the share of an
	 * affection in a health change, the sheet of an affection that fell): they are pushed while the action runs, but
	 * read after its message. A natural end keeps its place, at the start of the report or after the event that
	 * ended it
	 * @param packet
	 */
	private static followsTheAction(packet: CrowniclesPacket): boolean {
		if (packet instanceof PlayerAlterationEndedPacket) {
			return packet.cause !== ALTERATION_END_CAUSES.NATURAL;
		}
		return packet instanceof PlayerHealthAffectedPacket || packet instanceof PlayerAffectionFallenPacket || packet instanceof PlayerDebtRepayablePacket;
	}

	/**
	 * A shared response (guild daily, coin gift) can contain other players' gains. Only the recipient's
	 * own action gets the notice, inside the journal when there is one.
	 * Resolve this after all reward buffers have committed, without changing a shared reward packet.
	 */
	private static placeDebtNotice(packets: CrowniclesPacket[], keycloakId?: string): CrowniclesPacket[] {
		if (!packets.some(packet => packet instanceof PlayerDebtRepayablePacket)) {
			return packets;
		}
		const results = packets.filter(packet => !(packet instanceof PlayerDebtRepayablePacket));
		const notice = packets.find(packet => packet instanceof PlayerDebtRepayablePacket && packet.keycloakId === keycloakId);
		if (!keycloakId || !notice) {
			return results;
		}
		const journal = results.find(packet => packet instanceof CommandReportBigEventResultRes || packet instanceof CommandReportBigEventFightResultRes);
		if (journal) {
			const copy = journal instanceof CommandReportBigEventResultRes ? new CommandReportBigEventResultRes() : new CommandReportBigEventFightResultRes();
			results[results.indexOf(journal)] = Object.assign(copy, journal, { debtNowRepayable: true });
		}
		else {
			results.push(notice);
		}
		return results;
	}

	/**
	 * The death of a player is detected as soon as their health reaches 0, which can happen in the middle of a flow
	 * (e.g. before the outcome of a big event has been described). Sending the death packets last keeps the kill
	 * check on the only chokepoint that cannot be forgotten while preserving a readable order for the player.
	 * The packets telling what the action did to the alterations of the player come right before them.
	 * @param packets
	 */
	private static orderPackets(packets: CrowniclesPacket[]): CrowniclesPacket[] {
		const isDeath = (packet: CrowniclesPacket): boolean => packet instanceof PlayerDeathPacket;
		const isTrailing = (packet: CrowniclesPacket): boolean => !isDeath(packet) && PacketUtils.followsTheAction(packet);
		return [
			...packets.filter(packet => !isDeath(packet) && !isTrailing(packet)),
			...packets.filter(isTrailing),
			...packets.filter(isDeath)
		];
	}

	static sendPackets(context: PacketContext, packets: CrowniclesPacket[]): void {
		const responsePacket = {
			context,
			packets: PacketUtils.orderPackets(PacketUtils.placeDebtNotice(packets, context.keycloakId))
				.map(responsePacket => ({
					name: responsePacket.constructor.name,
					packet: responsePacket
				}))
		};

		const response = JSON.stringify(responsePacket);
		if (context.discord) {
			mqttClient.publish(MqttTopicUtils.getDiscordTopic(botConfig.PREFIX, context.discord.shardId), response);
			CrowniclesLogger.debug("Sent response to discord front", { response: responsePacket });
		}
		else if (context.webSocket) {
			mqttClient.publish(MqttTopicUtils.getWebSocketTopic(botConfig.PREFIX), response);
			CrowniclesLogger.debug("Sent response to web socket front", { response: responsePacket });
		}
		else {
			throw new Error("Unsupported platform");
		}
	}

	static announce(announcement: AnnouncementPacket, topic: string): void {
		const json = JSON.stringify(announcement);

		/*
		 * Retaining the message ensures that new subscribers will receive the announcement. So if the front is down, it will still receive the announcement when it comes back up.
		 * And if the MQTT server goes down, the announcement will still be available when it comes back up.
		 */
		mqttClient.publish(topic, json, { retain: true });
		CrowniclesLogger.debug("Sent Discord announcement", { json });
	}

	/**
	 * Publish an announcement only to the fronts listening right now: a live notification must not be replayed when a front restarts.
	 */
	static broadcast(announcement: AnnouncementPacket, topic: string): void {
		const json = JSON.stringify(announcement);
		mqttClient.publish(topic, json);
		CrowniclesLogger.debug("Sent live announcement", { json });
	}

	/** Asks Discord for a player's notification settings; it answers with a `DiscordNotificationPreferencesPacket`. */
	static requestDiscordNotificationPreferences(request: DiscordNotificationPreferencesRequest): void {
		mqttClient.publish(MqttTopicUtils.getDiscordNotificationPreferencesRequestTopic(botConfig.PREFIX), JSON.stringify(request));
	}

	static isMqttConnected(): boolean {
		return mqttClient.connected;
	}

	static sendNotifications(notifications: NotificationPacket[]): void {
		const serializedPackets: NotificationsSerializedPacket = {
			notifications: notifications.map(notification => ({
				type: notification.constructor.name,
				packet: notification
			}))
		};
		const json = JSON.stringify(serializedPackets);
		mqttClient.publish(MqttTopicUtils.getNotificationsTopic(botConfig.PREFIX), json, {
			retain: true,
			qos: 2
		});
		CrowniclesLogger.debug("Sent notifications", { json });

		// Asked for in the middle of a transaction, it would read the settings of the players on a connection already given back
		scheduleAfterCommit(() => publishAppNotifications(notifications), error => {
			CrowniclesLogger.errorWithObj("Could not send app notifications", error);
		});
	}
}
