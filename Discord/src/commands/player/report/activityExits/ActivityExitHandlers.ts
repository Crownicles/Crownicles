import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportSetOffRefusedRes,
	CommandReportSetOffRes,
	CommandReportWakeUpRes,
	TimedAffectionData
} from "../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { DiscordCache } from "../../../../bot/DiscordCache";
import { CrowniclesEmbed } from "../../../../messages/CrowniclesEmbed";
import i18n from "../../../../translations/i18n";
import { MessagesUtils } from "../../../../utils/MessagesUtils";
import { handleClassicError } from "../../../../utils/ErrorUtils";
import {
	escapeUsername, StringUtils
} from "../../../../utils/StringUtils";
import { formatAffectionLasting } from "../../../../utils/AlterationDisplayUtils";
import { Language } from "../../../../../../Lib/src/Language";
import { CrowniclesInteraction } from "../../../../messages/CrowniclesInteraction";

/**
 * Answer the click that left the activity: the reply deferred on it when Core answers a click, a follow-up of the
 * command otherwise (the button of the report)
 */
async function replyToActivityExit(context: PacketContext, interaction: CrowniclesInteraction, embed: CrowniclesEmbed): Promise<void> {
	if (context.discord?.buttonInteraction) {
		await MessagesUtils.editClickReply(context, { embeds: [embed] });
		return;
	}
	await interaction.followUp({ embeds: [embed] });
}

/**
 * Tell the player left their activity, and the affection it left them with
 */
async function sendActivityExit(context: PacketContext, exit: {
	titleKey: string;
	description: (lng: Language) => string;
	affection: TimedAffectionData;
}): Promise<void> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t(exit.titleKey, {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(StringUtils.joinParagraphs([
			exit.description(lng),
			formatAffectionLasting(exit.affection.id, exit.affection.endTime, lng)
		]));
	await replyToActivityExit(context, interaction, embed);
}

export async function handleWakeUp(packet: CommandReportWakeUpRes, context: PacketContext): Promise<void> {
	await sendActivityExit(context, {
		titleKey: "commands:report.wakeUpTitle",
		description: lng => i18n.t("commands:report.wakeUpDescription", { lng }),
		affection: packet.affection
	});
}

export async function handleWakeUpRefused(context: PacketContext): Promise<void> {
	await handleClassicError(context, "commands:report.wakeUpRefused");
}

export async function handleSetOff(packet: CommandReportSetOffRes, context: PacketContext): Promise<void> {
	await sendActivityExit(context, {
		titleKey: "commands:report.setOffTitle",
		description: lng => i18n.t("commands:report.setOffDescription", {
			lng,
			health: packet.healthLost
		}),
		affection: packet.affection
	});
}

export async function handleSetOffRefused(packet: CommandReportSetOffRefusedRes, context: PacketContext): Promise<void> {
	await handleClassicError(context, `commands:report.setOffRefused.${packet.reason}`, { health: packet.cost?.healthCost ?? 0 });
}
