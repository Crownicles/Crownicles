import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import { CommandReportReinforceSailAcceptPacketRes } from "../../../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorReinforceSailPacket } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorReinforceSail";
import { DiscordCache } from "../../../../bot/DiscordCache";
import { CrowniclesEmbed } from "../../../../messages/CrowniclesEmbed";
import i18n from "../../../../translations/i18n";
import { ReactionCollectorReturnTypeOrNull } from "../../../../packetHandlers/handlers/ReactionCollectorHandlers";
import {
	createConfirmationCollector, replaceConfirmationWithReport
} from "../../../../utils/ReportConfirmationCollector";
import {
	escapeUsername, StringUtils
} from "../../../../utils/StringUtils";
import { MessagesUtils } from "../../../../utils/MessagesUtils";

/**
 * The reinforced sail replaces the offer, and the report of the arrival follows in the reply to the click
 */
export async function handleReinforceSailAccept(packet: CommandReportReinforceSailAcceptPacketRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:report.reinforceSail.acceptTitle", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user);
	await replaceConfirmationWithReport(
		context,
		embed,
		i18n.t(`commands:report.reinforceSail.accept.${packet.damage}`, { lng }),
		i18n.t("commands:report.tokensNextStepArrived", { lng })
	);
}

/**
 * The materials stay in the bag: the player refused, or the offer does not stand anymore
 */
export async function handleReinforceSailNotDone(context: PacketContext, outcome: "refuse" | "unavailable"): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t(`commands:report.reinforceSail.${outcome}Title`, {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(i18n.t(`commands:report.reinforceSail.${outcome}Description`, { lng }))
		.setErrorColor();

	await MessagesUtils.editClickReply(context, { embeds: [embed] });
}

export async function createReinforceSailCollector(context: PacketContext, packet: ReactionCollectorReinforceSailPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const {
		damage, materials
	} = packet.data.data;
	const lng = DiscordCache.getInteraction(context.discord!.interaction)!.userLanguage;

	return await createConfirmationCollector(context, packet, {
		titleKey: "commands:report.reinforceSail.offerTitle",
		descriptionKey: "commands:report.reinforceSail.offerDescription",
		descriptionParams: {
			damage: i18n.t(`commands:report.reinforceSail.damages.${damage}`, { lng }),
			materials: StringUtils.joinLines(materials.map(material => i18n.t("commands:materialLoot.line", {
				lng,
				...material
			})))
		}
	});
}
