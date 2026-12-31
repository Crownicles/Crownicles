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
import { TestAiResult } from "../../../../Lib/src/types/TestAiResult";
import { Language } from "../../../../Lib/src/Language";
import { DiscordCache } from "../../bot/DiscordCache";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { escapeUsername } from "../../utils/StringUtils";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { CrowniclesErrorEmbed } from "../../messages/CrowniclesErrorEmbed";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import i18n from "../../translations/i18n";

/**
 * Room for the results in the description of an embed, which Discord limits to 4096 characters
 */
const MAX_RESULTS_LENGTH = 3900;

const MIN_RESULT_LENGTH = 100;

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
		commands, explanation, affectsEveryone, origin, cost, remainingBudget
	} = packet.data.data;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t(`commands:testAi.titles.${origin}`, {
			lng, pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(i18n.t("commands:testAi.confirmation", {
			lng, explanation, commands: commands.join("\n")
		}));
	embed.setFooter({
		text: i18n.t("commands:testAi.cost", {
			lng, cost, remainingBudget
		})
	});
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

/**
 * Results of the commands in a single text, the failures first. Each one gets an equal share of the room there is, and
 * the successes that do not fit are only counted
 */
function buildResultsDescription(results: TestAiResult[], lng: Language): string {
	const messageLength = Math.max(MIN_RESULT_LENGTH, Math.floor(MAX_RESULTS_LENGTH / results.length) - TestAiConstants.MAX_COMMAND_LENGTH);
	const lines = [...results]
		.sort((first, second) => Number(second.isError) - Number(first.isError))
		.map(({
			command, message, isError
		}) => i18n.t(isError ? "commands:testAi.failure" : "commands:testAi.success", {
			lng, command, message: message.slice(0, messageLength)
		}));
	const shownLines: string[] = [];
	let length = 0;
	for (const line of lines) {
		length += line.length + 1;
		if (length > MAX_RESULTS_LENGTH) {
			shownLines.push(i18n.t("commands:testAi.hiddenResults", {
				lng, count: lines.length - shownLines.length
			}));
			break;
		}
		shownLines.push(line);
	}
	return shownLines.join("\n");
}

export async function handleCommandTestAiAcceptPacketRes(packet: CommandTestAiAcceptPacketRes, context: PacketContext): Promise<void> {
	await MessagesUtils.editClickReply(context, {
		content: i18n.t("commands:testAi.accepted", {
			lng: context.discord!.language, count: packet.results.length
		}),
		embeds: [new CrowniclesEmbed().setDescription(buildResultsDescription(packet.results, context.discord!.language))]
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
