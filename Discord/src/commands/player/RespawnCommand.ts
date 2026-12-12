import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	CommandRespawnPacketReq,
	CommandRespawnPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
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
		i18n.t("commands:respawn.health", {
			lng, health: packet.health, maxHealth: packet.maxHealth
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
 * Handle the response to the respawn
 * @param packet
 * @param context
 */
export async function handleCommandRespawnPacketRes(packet: CommandRespawnPacketRes, context: PacketContext): Promise<void> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;

	await interaction.editReply({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:respawn.title", {
					lng, pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(StringUtils.joinParagraphs([
					i18n.t("commands:respawn.description", { lng }),
					buildRespawnSummary(packet, lng)
				]))
		]
	});
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("respawn"),
	getPacket,
	mainGuildCommand: false
};
