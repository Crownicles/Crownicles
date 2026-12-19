import { ICommand } from "../ICommand";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import i18n from "../../translations/i18n";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { SlashCommandBuilder } from "@discordjs/builders";
import { BotUtils } from "../../utils/BotUtils";
import {
	LANGUAGE, Language
} from "../../../../Lib/src/Language";
import {
	ActionRowBuilder, APIEmbedField, AutocompleteInteraction, ButtonBuilder, ButtonStyle
} from "discord.js";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { HelpConstants } from "../../../../Lib/src/constants/HelpConstants";
import { FightConstants } from "../../../../Lib/src/constants/FightConstants";
import {
	crowniclesClient, discordConfig
} from "../../bot/CrowniclesShard";
import {
} from "../../../../Lib/src/utils/TimeUtils";
import { CrowniclesLogger } from "../../../../Lib/src/logs/CrowniclesLogger";
import { escapeUsername } from "../../utils/StringUtils";
import { DiscordConstants } from "../../DiscordConstants";
import {
	searchAutocomplete, toDiscordChoices, AutocompleteSearchItem
} from "../../utils/AutocompleteUtils";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { CommandHelpPacketReq } from "../../../../Lib/src/packets/commands/CommandHelpPacket";

type HelpCommandKey = keyof typeof HelpConstants.COMMANDS_DATA;

const dmHelpCooldowns: Map<string, Date> = new Map<string, Date>();

/**
 * Get the list of commands mention from the command data
 * @param commandData
 * @param lng used for the error message in case the command doesn't exist
 */
function getListOfMentionFromCommandData(commandData: [string, {
	EMOTE: string;
	NAME: string;
	CATEGORY: string;
}], lng: Language): string {
	const commandName = commandData[1].NAME;
	const commandMention = BotUtils.commandsMentions.get(commandName);
	return commandMention ? commandMention : i18n.t("error:commandDoesntExist", { lng });
}

/**
 * Get all commands sorted by categories
 * @param language used for the error message in case the command doesn't exist
 */
function getCommandByCategories(language: Language): { [key: string]: string[] } {
	const utilCommands: string[] = [], playerCommands: string[] = [],
		missionCommands: string[] = [], guildCommands: string[] = [], petCommands: string[] = [];
	for (const commandData of Object.entries(HelpConstants.COMMANDS_DATA)) {
		switch (commandData[1].CATEGORY) {
			case HelpConstants.COMMAND_CATEGORY.UTIL:
				utilCommands.push(
					getListOfMentionFromCommandData(commandData, language)
				);
				break;
			case HelpConstants.COMMAND_CATEGORY.PLAYER:
				playerCommands.push(
					getListOfMentionFromCommandData(commandData, language)
				);
				break;
			case HelpConstants.COMMAND_CATEGORY.MISSION:
				missionCommands.push(
					getListOfMentionFromCommandData(commandData, language)
				);
				break;
			case HelpConstants.COMMAND_CATEGORY.GUILD:
				guildCommands.push(
					getListOfMentionFromCommandData(commandData, language)
				);
				break;
			case HelpConstants.COMMAND_CATEGORY.PET:
				petCommands.push(
					getListOfMentionFromCommandData(commandData, language)
				);
				break;
			default:
				break;
		}
	}
	return {
		utilCommands,
		playerCommands,
		missionCommands,
		guildCommands,
		petCommands
	};
}

/**
 * Updates the embed to make a generic help message
 * @param helpMessage
 * @param interaction
 */
function generateGenericHelpMessage(helpMessage: CrowniclesEmbed, interaction: CrowniclesInteraction): void {
	const lng = interaction.userLanguage;
	const {
		utilCommands,
		playerCommands,
		missionCommands,
		guildCommands,
		petCommands
	} = getCommandByCategories(lng);
	helpMessage.formatAuthor(i18n.t("commands:help.helpEmbedTitle", {
		lng,
		pseudo: escapeUsername(interaction.user.displayName)
	}), interaction.user);
	helpMessage.setDescription(
		`${i18n.t("commands:help.helpEmbedDescription", {
			lng,
			guideUrl: HelpConstants.GUIDE_URL
		})}\n${DiscordConstants.EMBED.EMPTY_FIELD_NAME}`
	);
	helpMessage.addFields([
		{
			name: i18n.t("commands:help.utilCommands", { lng }),
			value: `${utilCommands.sort()
				.join(HelpConstants.COMMAND_SEPARATOR_FOR_GENERAL_DESCRIPTION)}`
		},
		{
			name: i18n.t("commands:help.playerCommands", { lng }),
			value: `${playerCommands.join(HelpConstants.COMMAND_SEPARATOR_FOR_GENERAL_DESCRIPTION)}`
		},
		{
			name: i18n.t("commands:help.missionCommands", { lng }),
			value: `${missionCommands.join(HelpConstants.COMMAND_SEPARATOR_FOR_GENERAL_DESCRIPTION)}`
		},
		{
			name: i18n.t("commands:help.guildCommands", { lng }),
			value: `${guildCommands.sort()
				.join(HelpConstants.COMMAND_SEPARATOR_FOR_GENERAL_DESCRIPTION)}`
		},
		{
			name: i18n.t("commands:help.petCommands", { lng }),
			value: petCommands.sort()
				.join(HelpConstants.COMMAND_SEPARATOR_FOR_GENERAL_DESCRIPTION)
		}
	]);
}

/**
 * Build the button opening the player's guide, shown under every help message
 * @param lng
 */
function buildGuideButtonRow(lng: Language): ActionRowBuilder<ButtonBuilder> {
	return new ActionRowBuilder<ButtonBuilder>().addComponents(
		new ButtonBuilder()
			.setStyle(ButtonStyle.Link)
			.setURL(HelpConstants.GUIDE_URL)
			.setLabel(i18n.t("commands:help.guideButton", { lng }))
			.setEmoji(CrowniclesIcons.missions.book)
	);
}

/**
 * Get all the accepted words when searching the help for the commands
 */
function getCommandAliasMap(): Map<string, HelpCommandKey> {
	const helpAlias: Map<string, HelpCommandKey> = new Map<string, HelpCommandKey>();
	Object.entries(HelpConstants.ACCEPTED_SEARCH_WORDS)
		.forEach(commands => {
			for (const alias of commands[1]) {
				// Object.entries widens keys to string; every ACCEPTED_SEARCH_WORDS key is a COMMANDS_DATA key
				helpAlias.set(alias, commands[0] as HelpCommandKey);
			}
		});
	return helpAlias;
}

/**
 * Send a DM to the user with the help message if the user is not in the main server
 * It will also set a cooldown for the user to prevent spamming
 * @param interaction
 * @param lng
 */
function sendHelpDm(interaction: CrowniclesInteraction, lng: Language): void {
	const shard = crowniclesClient.shard;
	if (!shard) {
		return;
	}
	shard.broadcastEval(async (client, context) => {
		const guild = await client.guilds.fetch(context.mainServerId);
		if (guild.shard) {
			try {
				return Boolean(await guild.members.fetch(context.userId));
			}
			catch {
				return false;
			}
		}
		return false;
	}, {
		context: {
			mainServerId: discordConfig.MAIN_SERVER_ID,
			userId: interaction.user.id
		}
	})
		.then((ret: boolean[]) => {
			if (!ret.some(value => value)) {
				interaction.user.send({
					content: HelpConstants.HELP_INVITE_LINK,
					embeds: [
						new CrowniclesEmbed()
							.formatAuthor(i18n.t("commands:help.needHelp", {
								lng
							}), interaction.user)
							.setDescription(i18n.t("commands:help.needHelpDescription", {
								lng,
								inviteLink: HelpConstants.HELP_INVITE_LINK
							}))
					]
				})
					.catch(e => {
						CrowniclesLogger.errorWithObj(`Error while sending help DM to user ${interaction.user.id}`, e);
					});
			}

			dmHelpCooldowns.set(interaction.user.id, new Date(Date.now() + HelpConstants.HELP_DM_COOLDOWN_TIME));
		})
		.catch(error => {
			CrowniclesLogger.errorWithObj("Error while broadcasting the message in help command", error);
		});
}

/**
 * Build the embed field appended to /help replies when the command is invoked
 * in DM. Reminds the player that Crownicles is meant to be played on a server
 * and points them to the official server.
 * @param lng
 */
function buildDmNoticeField(lng: Language): APIEmbedField {
	return {
		name: i18n.t("commands:help.dmNoticeTitle", { lng }),
		value: i18n.t("commands:help.dmNoticeValue", {
			lng,
			inviteLink: HelpConstants.HELP_INVITE_LINK
		})
	};
}

/**
 * Resolve an asked command name to a known command key via the alias map, or null if unknown.
 * @param askedCommand
 */
function resolveAliasedCommand(askedCommand: string): HelpCommandKey | null {
	return getCommandAliasMap().get(askedCommand.toLowerCase()
		.replace(" ", "")) ?? null;
}

/**
 * Build the embed body for a specific command help (title, description and usage field).
 * @param helpMessage
 * @param command
 * @param lng
 */
function buildSpecificCommandEmbed(helpMessage: CrowniclesEmbed, command: HelpCommandKey, lng: Language): void {
	const commandData = HelpConstants.COMMANDS_DATA[command];
	const commandMention = BotUtils.commandsMentions.get(commandData.NAME);
	const commandMentionString: string = commandMention ? commandMention : i18n.t("error:commandDoesntExist", { lng });

	if (command === "FIGHT") {
		helpMessage.setImage(HelpConstants.FIGHT_HELP_IMAGE_URL.replace("{lng}", lng));
	}

	helpMessage.setTitle(
		i18n.t("commands:help.commandEmbedTitle", {
			lng,
			emote: commandData.EMOTE
		})
	)
		.setDescription(i18n.t(`commands:help.commands.${command}.description`, {
			lng,
			petSellMinPrice: PetConstants.SELL_PRICE.MIN,
			petSellMaxPrice: PetConstants.SELL_PRICE.MAX,
			friendlyFightLevelCap: FightConstants.FRIENDLY_FIGHT_LEVEL_CAP
		}))
		.addFields({
			name: i18n.t("commands:help.usageFieldTitle", { lng }),
			value: commandMentionString,
			inline: true
		});
}

/**
 * Send the help DM unless the user already received one recently
 * @param interaction
 * @param lng
 */
function sendHelpDmIfNotOnCooldown(interaction: CrowniclesInteraction, lng: Language): void {
	const dmCooldown = dmHelpCooldowns.get(interaction.user.id);
	if (!dmCooldown || dmCooldown.valueOf() < Date.now()) {
		sendHelpDm(interaction, lng);
	}
}

/**
 * Display the list of available commands and information about what they do, then let the Core count the help command for the campaign
 */
async function getPacket(interaction: CrowniclesInteraction): Promise<CommandHelpPacketReq> {
	const helpMessage = new CrowniclesEmbed();
	const command = interaction.options.get(i18n.t("discordBuilder:help.options.commandName.name", { lng: LANGUAGE.ENGLISH }));
	const askedCommand = command ? command.value as string : null;
	const lng = interaction.userLanguage;
	const isDm = !interaction.inGuild();

	const aliasedCommand = askedCommand ? resolveAliasedCommand(askedCommand) : null;
	const skipHelpDm = Boolean(askedCommand) && aliasedCommand === null;

	if (aliasedCommand) {
		buildSpecificCommandEmbed(helpMessage, aliasedCommand, lng);
	}
	else {
		generateGenericHelpMessage(helpMessage, interaction);
	}

	if (isDm) {
		helpMessage.addFields([buildDmNoticeField(lng)]);
	}
	await interaction.reply({
		embeds: [helpMessage],
		components: [buildGuideButtonRow(lng)]
	});

	// Send help DM if the user is not in the main server (skipped when already in DM or when the command was unknown)
	if (!isDm && !skipHelpDm) {
		sendHelpDmIfNotOnCooldown(interaction, lng);
	}

	return makePacket(CommandHelpPacketReq, {});
}

/**
 * Handle autocomplete for the help command
 * @param interaction
 */
async function handleAutocomplete(interaction: AutocompleteInteraction): Promise<void> {
	try {
		const focusedValue = interaction.options.getFocused();

		// If nothing is typed, show popular commands
		if (!focusedValue) {
			const choices = HelpConstants.POPULAR_COMMANDS.map(cmd => {
				const commandData = HelpConstants.COMMANDS_DATA[cmd.toUpperCase() as keyof typeof HelpConstants.COMMANDS_DATA];
				return {
					name: commandData?.NAME || cmd,
					value: cmd
				};
			});
			await interaction.respond(choices);
			return;
		}

		// Convert HelpConstants data to searchable items
		const searchItems: AutocompleteSearchItem[] = Object.entries(HelpConstants.ACCEPTED_SEARCH_WORDS).map(([commandKey, aliases]) => {
			const commandData = HelpConstants.COMMANDS_DATA[commandKey as keyof typeof HelpConstants.COMMANDS_DATA];
			return {
				key: commandKey,
				displayName: commandData?.NAME || commandKey.toLowerCase(),
				aliases
			};
		});

		// Search and convert to Discord format
		const matches = searchAutocomplete(searchItems, focusedValue);
		const choices = toDiscordChoices(matches);

		await interaction.respond(choices);
	}
	catch (error) {
		CrowniclesLogger.errorWithObj("Error while handling help autocomplete", error);

		// Respond with empty array to prevent Discord errors
		await interaction.respond([]);
	}
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("help")
		.addStringOption(option => SlashCommandBuilderGenerator.generateOption("help", "commandName", option)
			.setRequired(false)
			.setAutocomplete(true)) as SlashCommandBuilder,
	getPacket,
	handleAutocomplete,
	mainGuildCommand: false,
	allowedInDM: true
};
