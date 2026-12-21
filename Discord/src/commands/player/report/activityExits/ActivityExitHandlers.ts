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
	formatAffectionLasting, formatAffectionNotice, formatSleepRecovery
} from "../../../../utils/AlterationDisplayUtils";
import { sendWithRemedies } from "../../../../utils/AffectionDetails";
import { Language } from "../../../../../../Lib/src/Language";

type ActivityExitMessage = Pick<CommandReportWakeUpRes, "affection" | "affectionNotice" | "recovery"> & {
	titleKey: string;
	description: (lng: Language) => string;
};

function formatExitDescription(exit: ActivityExitMessage, lng: Language): string {
	return StringUtils.joinParagraphs([
		exit.description(lng),
		exit.recovery && formatSleepRecovery(exit.recovery, lng),
		exit.affectionNotice ? formatAffectionNotice(exit.affectionNotice, lng) : formatAffectionLasting(exit.affection, lng)
	]);
}

/**
 * Tell the player left their activity, and the affection it left them with
 */
async function sendActivityExit(context: PacketContext, exit: ActivityExitMessage): Promise<void> {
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
		.setDescription(formatExitDescription(exit, lng));
	const click = MessagesUtils.getButtonClick(context);
	await sendWithRemedies(interaction, exit.affectionNotice?.sheet, { embeds: [embed] },
		options => click ? click.editReply(options) : interaction.followUp(options));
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
