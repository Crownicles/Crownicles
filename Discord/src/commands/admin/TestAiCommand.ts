import { SlashCommandBuilder } from "discord.js";
import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	CommandTestAiAcceptPacketRes, CommandTestAiErrorPacketRes, CommandTestAiPacketReq
} from "../../../../Lib/src/packets/commands/CommandTestAiPacket";
import {
	ReactionCollectorTestAiAskOpusReaction, ReactionCollectorTestAiPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorTestAi";
import { TestAiConstants } from "../../../../Lib/src/constants/TestAiConstants";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import { DiscordCache } from "../../bot/DiscordCache";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { escapeUsername } from "../../utils/StringUtils";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { CrowniclesErrorEmbed } from "../../messages/CrowniclesErrorEmbed";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import i18n from "../../translations/i18n";

async function getPacket(interaction: CrowniclesInteraction): Promise<CommandTestAiPacketReq> {
	const request = interaction.options.get("request", true).value as string;

	// Claude takes longer to answer than the 3 seconds Discord leaves
	await interaction.deferReply();
	return makePacket(CommandTestAiPacketReq, { request });
}

export async function handleCommandTestAiErrorPacketRes(packet: CommandTestAiErrorPacketRes, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const payload = {
		embeds: [
			new CrowniclesErrorEmbed(interaction.user, context, interaction, i18n.t(`commands:testAi.errors.${packet.error}`, {
				lng: interaction.userLanguage,
				details: packet.details
			}))
		]
	};

	// The reply to the command holds the first suggestion, which stays readable
	await (packet.origin === TestAiConstants.ORIGINS.REQUEST ? interaction.editReply(payload) : interaction.channel.send(payload));
}

/**
 * Show the suggested commands, executed by Core only once the player accepts them
 */
export async function createTestAiCollector(context: PacketContext, packet: ReactionCollectorTestAiPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;
	const {
		commands, explanation, affectsEveryone, origin
	} = packet.data.data;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t(`commands:testAi.titles.${origin}`, {
			lng, pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(i18n.t("commands:testAi.confirmation", {
			lng, explanation, commands: commands.join("\n")
		}));
	if (affectsEveryone) {
		embed.setErrorColor()
			.addFields({
				name: i18n.t("commands:testAi.globalWarningTitle", { lng }),
				value: i18n.t("commands:testAi.globalWarning", { lng })
			});
	}
	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, {
		extraChoices: packet.reactions.some(reaction => reaction.type === ReactionCollectorTestAiAskOpusReaction.name)
			? [
				{
					emoji: CrowniclesIcons.collectors.askOpus,
					label: i18n.t("commands:testAi.askOpus", { lng }),
					reaction: ReactionCollectorTestAiAskOpusReaction.name
				}
			]
			: []
	});
}

export async function handleCommandTestAiAcceptPacketRes(packet: CommandTestAiAcceptPacketRes, context: PacketContext): Promise<void> {
	await MessagesUtils.editClickReply(context, {
		content: i18n.t("commands:testAi.accepted", {
			lng: context.discord!.language, count: packet.commandsCount
		})
	});
}

export async function handleCommandTestAiRefusePacketRes(context: PacketContext): Promise<void> {
	await MessagesUtils.editClickReply(context, { content: i18n.t("commands:testAi.refused", { lng: context.discord!.language }) });
}

export async function handleCommandTestAiOpusPacketRes(context: PacketContext): Promise<void> {
	await MessagesUtils.editClickReply(context, { content: i18n.t("commands:testAi.opusThinking", { lng: context.discord!.language }) });
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("testAi")
		.addStringOption(option => SlashCommandBuilderGenerator.generateOption("testAi", "request", option)
			.setRequired(true)
			.setMaxLength(TestAiConstants.MAX_REQUEST_LENGTH)) as SlashCommandBuilder,
	getPacket,
	mainGuildCommand: false
};
