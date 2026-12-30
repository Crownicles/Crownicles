import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportSetOffRefusedRes,
	CommandReportSetOffRes,
	CommandReportWakeUpRes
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
	formatActionAffection, formatAffectionNotice, formatDamage, formatSleepRecovery, withDamageCause
} from "../../../../utils/AlterationDisplayUtils";
import { sendWithRemedies } from "../../../../utils/AffectionDetails";
import { Language } from "../../../../../../Lib/src/Language";

type ActivityExit = CommandReportWakeUpRes | CommandReportSetOffRes;

function formatExitDescription(exit: ActivityExit, lng: Language): string {
	const description = "healthLost" in exit
		? withDamageCause(i18n.t("commands:report.setOffDescription", {
			lng, health: formatDamage(exit.healthLost, exit.extraDamage, lng)
		}), exit.extraDamage, lng)
		: i18n.t("commands:report.wakeUpDescription", { lng });
	return StringUtils.joinParagraphs([
		description,
		"recovery" in exit && exit.recovery ? formatSleepRecovery(exit.recovery, lng) : null,
		exit.affectionNotice ? formatAffectionNotice(exit.affectionNotice, lng) : formatActionAffection(exit.affection, lng)
	]);
}

/**
 * Tell the player left their activity, and the affection it left them with
 */
export async function handleActivityExit(exit: ActivityExit, context: PacketContext): Promise<void> {
	const interaction = context.discord ? DiscordCache.getInteraction(context.discord.interaction) : null;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const titleKey = "healthLost" in exit ? "commands:report.setOffTitle" : "commands:report.wakeUpTitle";
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t(titleKey, {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(formatExitDescription(exit, lng));
	const click = MessagesUtils.getButtonClick(context);
	await sendWithRemedies(interaction, exit.affectionNotice?.sheet, { embeds: [embed] },
		options => click ? click.editReply(options) : interaction.followUp(options));
}

export async function handleWakeUpRefused(context: PacketContext): Promise<void> {
	await handleClassicError(context, "commands:report.wakeUpRefused");
}

export async function handleSetOffRefused(packet: CommandReportSetOffRefusedRes, context: PacketContext): Promise<void> {
	await handleClassicError(context, `commands:report.setOffRefused.${packet.reason}`, { health: packet.cost?.healthCost ?? 0 });
}
