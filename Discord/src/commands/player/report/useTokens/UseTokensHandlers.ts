import { ButtonInteraction } from "discord.js";
import {
	makePacket, PacketContext
} from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportPacketReq, CommandReportUseTokensAcceptPacketRes
} from "../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorUseTokensPacket } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorUseTokens";
import { DiscordCache } from "../../../../bot/DiscordCache";
import { CrowniclesEmbed } from "../../../../messages/CrowniclesEmbed";
import i18n from "../../../../translations/i18n";
import { ReactionCollectorReturnTypeOrNull } from "../../../../packetHandlers/handlers/ReactionCollectorHandlers";
import { createConfirmationCollector } from "../../../../utils/ReportConfirmationCollector";
import {
	escapeUsername, StringUtils
} from "../../../../utils/StringUtils";
import { MessagesUtils } from "../../../../utils/MessagesUtils";
import { CrowniclesInteraction } from "../../../../messages/CrowniclesInteraction";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";
import { sendPacketAsNewCommand } from "../../../../utils/ClickCommandUtils";

/**
 * The spent tokens replace the confirmation, and the report follows in the reply to the click
 */
export async function handleUseTokensAccept(packet: CommandReportUseTokensAcceptPacketRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;

	const description = i18n.t("commands:report.tokensUsedSuccessDescription", {
		lng,
		count: packet.tokensSpent
	});
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.tokensUsedSuccessTitle", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(description);

	const click = MessagesUtils.getButtonClick(context);
	if (!click) {
		// The click expired: the report could only overwrite the reply to the command, so the player is asked to run it
		embed.setDescription(StringUtils.joinParagraphs([
			description,
			i18n.t(packet.isArrived ? "commands:report.tokensNextStepArrived" : "commands:report.tokensNextStepSmallEvent", { lng })
		]));
		await MessagesUtils.editClickReply(context, { embeds: [embed] });
		return;
	}

	// The cached click is the discord.js button interaction, which knows the message of its button
	const { message } = click as CrowniclesInteraction & Pick<ButtonInteraction, "message">;
	await DiscordCollectorUtils.editWithoutBlocking(message, { embeds: [embed] });
	sendPacketAsNewCommand(context, click, makePacket(CommandReportPacketReq, {}));
}

export async function handleUseTokensRefuse(context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;

	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.tokensUsedRefusedTitle", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(i18n.t("commands:report.tokensUsedRefusedDescription", { lng }))
		.setErrorColor();

	await MessagesUtils.editClickReply(context, { embeds: [embed] });
}

export async function createUseTokensCollector(context: PacketContext, packet: ReactionCollectorUseTokensPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const data = packet.data.data;

	return await createConfirmationCollector(context, packet, {
		titleKey: "commands:report.useTokensConfirmTitle",
		descriptionKey: "commands:report.useTokensConfirmDescription",
		descriptionParams: {
			count: data.cost,
			playerTokens: data.playerTokens
		}
	});
}
