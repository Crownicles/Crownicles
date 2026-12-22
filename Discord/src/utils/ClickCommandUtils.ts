import {
	CrowniclesPacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesInteraction } from "../messages/CrowniclesInteraction";
import { PacketUtils } from "./PacketUtils";

/**
 * Send a request as if the click was a command of its own: Core's answer is displayed in the reply to the click, which
 * must be deferred, and leaves the message carrying the button as it is
 * @param context - The context of the message carrying the button
 * @param click
 * @param packet
 */
export function sendPacketAsNewCommand(context: PacketContext, click: CrowniclesInteraction, packet: CrowniclesPacket): void {
	const { discord } = context;
	if (!discord) {
		return;
	}
	DiscordCache.cacheInteraction(click);
	PacketUtils.sendPacketToBackend({
		frontEndOrigin: context.frontEndOrigin,
		frontEndSubOrigin: context.frontEndSubOrigin,
		keycloakId: context.keycloakId,
		rightGroups: context.rightGroups,
		discord: {
			user: discord.user, interaction: click.id, channel: discord.channel, language: discord.language, shardId: discord.shardId
		}
	}, packet);
}
