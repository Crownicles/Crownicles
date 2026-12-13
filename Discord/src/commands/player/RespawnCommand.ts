import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	CommandRespawnPacketReq,
	CommandRespawnPacketRes,
	CommandRespawnWaitPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import {
	ReactionCollectorRespawnData,
	ReactionCollectorRespawnPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import {
	asMilliseconds, millisecondsToSeconds
} from "../../../../Lib/src/utils/TimeUtils";
import { DiscordCache } from "../../bot/DiscordCache";
import i18n from "../../translations/i18n";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import {
	escapeUsername, StringUtils
} from "../../utils/StringUtils";
import { Language } from "../../../../Lib/src/Language";

/**
 * Get the respawn packet to send it to the server
 * @param interaction
 */
async function getPacket(interaction: CrowniclesInteraction): Promise<CommandRespawnPacketReq> {
	await interaction.deferReply();
	return makePacket(CommandRespawnPacketReq, {});
}

/**
 * Lines of what the player gets back and pays at /respawn: the health and the alteration given back, the score lost,
 * then the repair bill, how it was paid and the debt it leaves
 * @param packet
 * @param lng
 */
export function buildRespawnSummary(packet: CommandRespawnPacketRes, lng: Language): string {
	return StringUtils.joinLines([
		i18n.t(packet.restedHealth > 0 ? "commands:respawn.healthWithRest" : "commands:respawn.health", {
			lng, health: packet.health, maxHealth: packet.maxHealth, rested: packet.restedHealth
		}),
		packet.alteration && i18n.t("commands:respawn.alteration", {
			lng, effectId: packet.alteration.effectId, duration: i18n.formatDuration(packet.alteration.duration, lng)
		}),
		i18n.t("commands:respawn.lostScore", {
			lng, count: packet.lostScore
		}),
		packet.repairBill > 0 && i18n.t("commands:respawn.repairBill", {
			lng, bill: packet.repairBill
		}),
		packet.paidMoney > 0 && i18n.t("commands:respawn.paidMoney", {
			lng, paid: packet.paidMoney
		}),
		packet.debtAdded > 0 && i18n.t("commands:respawn.debtAdded", {
			lng, debtAdded: packet.debtAdded
		}),
		packet.debtErased > 0 && i18n.t("commands:respawn.debtErased", {
			lng, debtErased: packet.debtErased
		}),
		packet.debt > 0 && i18n.t("commands:respawn.debt", {
			lng, debt: packet.debt
		})
	]);
}

/**
 * Answer /respawn, in the reply to the click of the confirmation when there was one, in the reply to the command otherwise
 */
async function replyToRespawn(context: PacketContext, reply: {
	titleKey: string;
	description: (lng: Language) => string;
}): Promise<void> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	await MessagesUtils.editClickOrCommandReply(context, {
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t(reply.titleKey, {
					lng, pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(reply.description(lng))
		]
	});
}

/**
 * Handle the response to the respawn
 * @param packet
 * @param context
 */
export async function handleCommandRespawnPacketRes(packet: CommandRespawnPacketRes, context: PacketContext): Promise<void> {
	await replyToRespawn(context, {
		titleKey: "commands:respawn.title",
		description: lng => StringUtils.joinParagraphs([
			i18n.t("commands:respawn.description", { lng }),
			buildRespawnSummary(packet, lng)
		])
	});
}

/**
 * A Discord timestamp counts in seconds
 */
function toDiscordTimestamp(epochMilliseconds: number): number {
	return Math.floor(millisecondsToSeconds(asMilliseconds(epochMilliseconds)));
}

/**
 * What coming back now gives back and costs, and when the rest gives back the whole health
 * @param data
 * @param lng
 */
export function buildRespawnConfirmation(data: ReactionCollectorRespawnData, lng: Language): string {
	return StringUtils.joinParagraphs([
		StringUtils.joinLines([
			i18n.t("commands:respawn.confirm.health", {
				lng, health: data.health, maxHealth: data.maxHealth
			}),
			i18n.t("commands:respawn.confirm.fullRecovery", {
				lng, fullRecoveryAt: toDiscordTimestamp(data.fullRecoveryAt)
			})
		]),
		StringUtils.joinLines([
			i18n.t("commands:respawn.lostScore", {
				lng, count: data.lostScore
			}),
			data.repairBill > 0 && i18n.t("commands:respawn.repairBill", {
				lng, bill: data.repairBill
			}),
			data.debtAdded > 0 && i18n.t("commands:respawn.debtAdded", {
				lng, debtAdded: data.debtAdded
			})
		])
	]);
}

/**
 * Ask a player who has not rested long enough to come back with their whole health whether they come back now
 * @param context
 * @param packet
 */
export async function createRespawnCollector(context: PacketContext, packet: ReactionCollectorRespawnPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:respawn.confirm.title", {
			lng, pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(buildRespawnConfirmation(packet.data.data, lng));
	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, {
		emojis: {
			accept: CrowniclesIcons.commands.respawn,
			refuse: CrowniclesIcons.notifications.types.recovered
		},
		labels: {
			accept: i18n.t("commands:respawn.confirm.accept", { lng }),
			refuse: i18n.t("commands:respawn.confirm.refuse", { lng })
		}
	});
}

/**
 * The player stays down to rest
 * @param packet
 * @param context
 */
export async function handleCommandRespawnWaitPacketRes(packet: CommandRespawnWaitPacketRes, context: PacketContext): Promise<void> {
	await replyToRespawn(context, {
		titleKey: "commands:respawn.wait.title",
		description: lng => i18n.t("commands:respawn.wait.description", {
			lng, fullRecoveryAt: toDiscordTimestamp(packet.fullRecoveryAt)
		})
	});
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("respawn"),
	getPacket,
	mainGuildCommand: false
};
