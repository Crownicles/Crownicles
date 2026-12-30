import {
	makePacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import { CommandReportPacketReq } from "../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorCreationPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, parseEmoji
} from "discord.js";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	DiscordCollectorUtils, disableRows
} from "./DiscordCollectorUtils";
import { sendInteractionNotForYou } from "./ErrorUtils";
import { CrowniclesEmbed } from "../messages/CrowniclesEmbed";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { Language } from "../../../Lib/src/Language";
import i18n from "../translations/i18n";
import {
	escapeUsername, StringUtils
} from "./StringUtils";
import { MessagesUtils } from "./MessagesUtils";
import { CrowniclesInteraction } from "../messages/CrowniclesInteraction";
import { sendPacketAsNewCommand } from "./ClickCommandUtils";

/**
 * Configuration for a confirmation collector
 */
interface ConfirmationCollectorConfig {
	titleKey: string;
	descriptionKey: string;
	descriptionParams: Record<string, unknown>;
}

/**
 * Creates a standard accept/refuse confirmation collector with an embed
 * Used by the use tokens and the reinforce sail collectors
 */
export async function createConfirmationCollector(
	context: PacketContext,
	packet: ReactionCollectorCreationPacket,
	config: ConfirmationCollectorConfig
): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction.userLanguage;

	const embed = buildConfirmationEmbed(interaction, lng, config);
	const row = buildAcceptRefuseButtons();

	const msg = await interaction.followUp({
		embeds: [embed],
		components: [row]
	});

	if (!msg) {
		return null;
	}

	return setupButtonCollector(msg, row, embed, packet, context, lng);
}

/**
 * Build the confirmation embed
 */
function buildConfirmationEmbed(
	interaction: ReturnType<typeof DiscordCache.getInteraction>,
	lng: Language,
	config: ConfirmationCollectorConfig
): CrowniclesEmbed {
	return new CrowniclesEmbed()
		.formatAuthor(i18n.t(config.titleKey, {
			lng,
			pseudo: escapeUsername(interaction!.user.displayName)
		}), interaction!.user)
		.setDescription(i18n.t(config.descriptionKey, {
			lng,
			...config.descriptionParams
		}));
}

/**
 * Build the accept/refuse buttons row
 */
function buildAcceptRefuseButtons(): ActionRowBuilder<ButtonBuilder> {
	const row = new ActionRowBuilder<ButtonBuilder>();

	const acceptButton = new ButtonBuilder()
		.setEmoji(parseEmoji(CrowniclesIcons.collectors.accept)!)
		.setCustomId("accept")
		.setStyle(ButtonStyle.Secondary);

	const refuseButton = new ButtonBuilder()
		.setEmoji(parseEmoji(CrowniclesIcons.collectors.refuse)!)
		.setCustomId("refuse")
		.setStyle(ButtonStyle.Secondary);

	row.addComponents(acceptButton, refuseButton);
	return row;
}

/**
 * Setup the button collector with handlers
 */
function setupButtonCollector(
	msg: Awaited<ReturnType<NonNullable<ReturnType<typeof DiscordCache.getInteraction>>["followUp"]>>,
	row: ActionRowBuilder<ButtonBuilder>,
	embed: CrowniclesEmbed,
	packet: ReactionCollectorCreationPacket,
	context: PacketContext,
	lng: Language
): ReactionCollectorReturnTypeOrNull {
	const buttonCollector = msg!.createMessageComponentCollector({
		time: packet.endTime - Date.now()
	});

	let answered = false;

	buttonCollector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		if (buttonInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}

		// Claimed before any await: a later click would display the question again over the answer to the first one
		if (answered) {
			await DiscordCollectorUtils.deferUpdate(buttonInteraction);
			return;
		}
		answered = true;

		await DiscordCollectorUtils.deferReply(buttonInteraction);

		disableRows([row]);
		await DiscordCollectorUtils.editWithoutBlocking(msg!, {
			embeds: [embed],
			components: [row]
		});

		const reactionIndex = buttonInteraction.customId === "accept" ? 0 : 1;
		DiscordCollectorUtils.sendReaction(packet, context, context.keycloakId!, buttonInteraction, reactionIndex);
	});

	buttonCollector.on("end", async () => {
		disableRows([row]);

		// The embed is not sent again: the answer to the confirmation may have replaced it
		await msg!.edit({ components: [row] }).catch(() => null);
	});

	return [buttonCollector];
}

/**
 * The answer to an accepted confirmation replaces it, and the report follows in the reply to the click
 * @param context
 * @param embed - The answer, whose description is set here
 * @param description
 * @param nextStep - What the player is told when the report cannot follow
 */
export async function replaceConfirmationWithReport(
	context: PacketContext,
	embed: CrowniclesEmbed,
	description: string,
	nextStep: string
): Promise<void> {
	const click = MessagesUtils.getButtonClick(context);
	if (!click) {
		// The click expired: the report could only overwrite the reply to the command, so the player is asked to run it
		embed.setDescription(StringUtils.joinParagraphs([description, nextStep]));
		await MessagesUtils.editClickReply(context, { embeds: [embed] });
		return;
	}
	embed.setDescription(description);

	// The cached click is the discord.js button interaction, which knows the message of its button
	const { message } = click as CrowniclesInteraction & Pick<ButtonInteraction, "message">;
	await DiscordCollectorUtils.editWithoutBlocking(message, { embeds: [embed] });
	sendPacketAsNewCommand(context, click, makePacket(CommandReportPacketReq, {}));
}
