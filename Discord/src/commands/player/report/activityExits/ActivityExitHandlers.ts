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
import {
	formatAffectionLasting, formatAffectionNotice, formatSleepRecovery
} from "../../../../utils/AlterationDisplayUtils";
import {
	collectRemedies, remediesRow
} from "../../../../utils/AffectionDetails";
import { Language } from "../../../../../../Lib/src/Language";

/**
 * Tell the player left their activity, and the affection it left them with
 */
async function sendActivityExit(context: PacketContext, exit: {
	titleKey: string;
	description: (lng: Language) => string;
	affection: TimedAffectionData;
	affectionNotice?: CommandReportWakeUpRes["affectionNotice"];
	recovery?: CommandReportWakeUpRes["recovery"];
}): Promise<void> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const { affectionNotice } = exit;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t(exit.titleKey, {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(StringUtils.joinParagraphs([
			exit.description(lng),
			exit.recovery && formatSleepRecovery(exit.recovery, lng),
			affectionNotice ? formatAffectionNotice(affectionNotice, lng) : formatAffectionLasting(exit.affection.id, exit.affection.endTime, lng)
		]));
	const options = {
		embeds: [embed],
		...affectionNotice ? { components: [remediesRow(lng)] } : {}
	};
	const click = MessagesUtils.getButtonClick(context);
	const message = click ? await click.editReply(options) : await interaction.followUp(options);
	if (message && affectionNotice) {
		collectRemedies(message, affectionNotice.sheet, interaction.user.id, lng);
	}
}

export async function handleWakeUp(packet: CommandReportWakeUpRes, context: PacketContext): Promise<void> {
	await sendActivityExit(context, {
		titleKey: "commands:report.wakeUpTitle",
		description: lng => i18n.t("commands:report.wakeUpDescription", { lng }),
		...packet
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
		...packet
	});
}

export async function handleSetOffRefused(packet: CommandReportSetOffRefusedRes, context: PacketContext): Promise<void> {
	await handleClassicError(context, `commands:report.setOffRefused.${packet.reason}`, { health: packet.cost?.healthCost ?? 0 });
}
