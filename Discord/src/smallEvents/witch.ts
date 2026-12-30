import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import i18n from "../translations/i18n";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, Message, parseEmoji
} from "discord.js";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { sendInteractionNotForYou } from "../utils/ErrorUtils";
import { ReactionCollectorWitchPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorWitch";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../utils/SmallEventUtils";
import { buildRecipeDiscoveryMessage } from "../utils/CookingDisplayUtils";
import { SmallEventWitchResultPacket } from "../../../Lib/src/packets/smallEvents/SmallEventWitchPacket";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { MessagesUtils } from "../utils/MessagesUtils";
import { buildWitchResultDescription } from "./WitchResultDescription";
import { getChoiceLabel } from "../utils/MaskedChoicesUtils";

export async function witchCollector(context: PacketContext, packet: ReactionCollectorWitchPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction.userLanguage;

	let witchIngredients = "\n\n";
	const reactions: [string, string][] = [];
	for (const reaction of packet.reactions) {
		const ingredientId = reaction.data.id;
		const emoji = CrowniclesIcons.witchSmallEvent[ingredientId];
		witchIngredients += `${emoji} ${getChoiceLabel(i18n.t(`smallEvents:witch.witchEventNames.${ingredientId}`, { lng }), packet.data.data.choicesMasked, lng)}\n`;
		reactions.push([ingredientId, emoji]);
	}

	const intro = getRandomSmallEventIntro(lng, packet.sceneries);
	const embed = new CrowniclesSmallEventEmbed(
		"witch",
		intro
		+ getRandomSmallEventText("smallEvents:witch.intro", lng, packet.sceneries)
		+ getRandomSmallEventText("smallEvents:witch.description", lng, packet.sceneries)
		+ getRandomSmallEventText("smallEvents:witch.situation", lng, packet.sceneries)
		+ witchIngredients,
		interaction.user,
		lng
	);

	const row = new ActionRowBuilder<ButtonBuilder>();

	// Create buttons
	for (const reaction of reactions) {
		const button = new ButtonBuilder()
			.setEmoji(parseEmoji(reaction[1])!)
			.setCustomId(reaction[0])
			.setStyle(ButtonStyle.Secondary);
		row.addComponents(button);
	}

	// Edit message
	const msg = await interaction?.editReply({
		embeds: [embed],
		components: [row]
	}) as Message;

	// Create a button collector
	const buttonCollector = msg.createMessageComponentCollector({
		time: packet.endTime - Date.now()
	});

	// Send an error if someone uses the collector that is not intended for them and stop if it's the owner
	buttonCollector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		if (buttonInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}

		await DiscordCollectorUtils.deferReply(buttonInteraction);
		DiscordCollectorUtils.sendReaction(
			packet,
			context,
			context.keycloakId!,
			buttonInteraction,
			packet.reactions.findIndex(reaction => reaction.data.id === buttonInteraction.customId)
		);
	});

	buttonCollector.on("end", async () => {
		// Disable buttons instead of removing them
		row.components.forEach(component => {
			component.setDisabled(true);
		});

		await msg.edit({ components: [row] });
	});

	return [buttonCollector];
}

export async function witchResult(packet: SmallEventWitchResultPacket, context: PacketContext): Promise<void> {
	const interaction = MessagesUtils.getCurrentInteraction(context);
	if (!interaction) {
		return;
	}
	const lng = context.discord!.language;
	let description = buildWitchResultDescription(packet, lng);

	if (packet.discoveredRecipe) {
		description += `\n\n${buildRecipeDiscoveryMessage([packet.discoveredRecipe], lng)}`;
	}

	await (interaction.isRepliable() ? interaction.followUp : interaction.editReply).bind(interaction)({
		embeds: [
			new CrowniclesSmallEventEmbed(
				"witch",
				description,
				interaction.user,
				lng
			)
		]
	});
}
