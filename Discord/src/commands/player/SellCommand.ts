import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { ICommand } from "../ICommand";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import { DiscordCache } from "../../bot/DiscordCache";
import { MessagesUtils } from "../../utils/MessagesUtils";
import i18n from "../../translations/i18n";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import {
	CommandSellItemSuccessPacket,
	CommandSellPacketReq
} from "../../../../Lib/src/packets/commands/CommandSellPacket";
import { ItemCategory } from "../../../../Lib/src/constants/ItemConstants";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { ReactionCollectorRefuseReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import {
	ReactionCollectorSellItemReaction,
	ReactionCollectorSellPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorSell";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import {
	ActionRowBuilder,
	ButtonBuilder,
	ButtonInteraction,
	ButtonStyle,
	ComponentType,
	InteractionCollector,
	Message,
	parseEmoji,
	StringSelectMenuBuilder,
	StringSelectMenuInteraction,
	StringSelectMenuOptionBuilder
} from "discord.js";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import {
	disableRows, DiscordCollectorUtils
} from "../../utils/DiscordCollectorUtils";
import { PacketUtils } from "../../utils/PacketUtils";
import { ReactionCollectorResetTimerPacketReq } from "../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";
import { escapeUsername } from "../../utils/StringUtils";
import {
	baseMoney, withMoneyBlessing
} from "../../utils/MoneyDisplayUtils";

/**
 * Get the packet
 */
async function getPacket(interaction: CrowniclesInteraction): Promise<CommandSellPacketReq> {
	await interaction.deferReply();
	return makePacket(CommandSellPacketReq, {});
}

export async function handleCommandSellSuccessPacket(packet: CommandSellItemSuccessPacket, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);

	if (!interaction) {
		return;
	}

	const lng = context.discord!.language;
	const title = i18n.t("commands:sell.soldMessageTitle", {
		lng,
		pseudo: escapeUsername(interaction.user.displayName)
	});
	const description = i18n.t(
		packet.item.category === ItemCategory.POTION && packet.price === 0
			? "commands:sell.potionDestroyedMessage"
			: "commands:sell.soldMessage",
		{
			lng,
			item: DisplayUtils.getSimpleItemDisplay(packet.item, lng),
			value: baseMoney(packet.price, packet.moneyBlessingBonus)
		}
	);

	await MessagesUtils.editClickReply(context, {
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(title, interaction.user)
				.setDescription(withMoneyBlessing(description, packet.moneyBlessingBonus, lng))
		]
	});
}

type SellSending = {
	packet: ReactionCollectorSellPacket;
	context: PacketContext;
};

/**
 * What ends the confirmation collector: Core's deadline when it is cached on its own, the selection collector otherwise
 */
const SELL_CONFIRMATION_LIFETIME = {
	CORE_DEADLINE: "coreDeadline",
	SELECTION: "selection"
} as const;

type SellConfirmationLifetime = typeof SELL_CONFIRMATION_LIFETIME[keyof typeof SELL_CONFIRMATION_LIFETIME];

/**
 * Ask the player to confirm the sale of an item
 * @param sending - Collector packet and context the reactions are sent with
 * @param interaction - Interaction whose reply displays the confirmation
 * @param reactionsInfo - Reactions sent to Core when the player accepts or refuses
 * @param lifetime - What ends the confirmation collector
 */
async function validateSell(
	sending: SellSending,
	interaction: CrowniclesInteraction | StringSelectMenuInteraction,
	reactionsInfo: {
		reaction: ReactionCollectorSellItemReaction; reactionIndex: number; refuseReactionIndex: number;
	},
	lifetime: SellConfirmationLifetime
): Promise<ReactionCollectorReturnTypeOrNull> {
	const {
		packet, context
	} = sending;
	const lng = context.discord!.language;
	const {
		item, price, moneyBlessingBonus
	} = reactionsInfo.reaction;
	const description = i18n.t(item.category === ItemCategory.POTION && price === 0 ? "commands:sell.confirmThrowAway" : "commands:sell.confirmSell", {
		lng,
		item: DisplayUtils.getSimpleItemDisplay(item, lng),
		value: baseMoney(price, moneyBlessingBonus)
	});
	const validateClassChangeEmbed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:sell.sellTitle", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(withMoneyBlessing(description, moneyBlessingBonus, lng));

	const refuseCustomId = "refuse";
	const acceptCustomId = "validate";

	const validateRow = new ActionRowBuilder<ButtonBuilder>()
		.addComponents(new ButtonBuilder()
			.setEmoji(parseEmoji(CrowniclesIcons.collectors.accept)!)
			.setCustomId(acceptCustomId)
			.setStyle(ButtonStyle.Secondary))
		.addComponents(new ButtonBuilder()
			.setEmoji(parseEmoji(CrowniclesIcons.collectors.refuse)!)
			.setCustomId(refuseCustomId)
			.setStyle(ButtonStyle.Secondary));

	const validateMsg = await interaction.editReply({
		embeds: [validateClassChangeEmbed],
		components: [validateRow]
	}) as Message;

	/*
	 * Only the confirmation buttons: an expired selection displays this confirmation on the selection message (#5059).
	 * The lifetime is computed once the reply is displayed, so a slow reply cannot keep the confirmation open after Core's deadline
	 */
	const validateCollector = validateMsg.createMessageComponentCollector({
		componentType: ComponentType.Button,
		filter: buttonInteraction => buttonInteraction.customId === acceptCustomId || buttonInteraction.customId === refuseCustomId,
		time: lifetime === SELL_CONFIRMATION_LIFETIME.CORE_DEADLINE ? DiscordCollectorUtils.getRemainingCollectorTime(packet) : undefined
	});

	validateCollector.on("collect", async (validateInteraction: ButtonInteraction) => {
		if (validateInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(validateInteraction.user, validateInteraction, lng);
			return;
		}

		await DiscordCollectorUtils.deferReply(validateInteraction);

		if (validateInteraction.customId === refuseCustomId) {
			DiscordCollectorUtils.sendReaction(
				packet,
				context,
				context.keycloakId!,
				validateInteraction,
				reactionsInfo.refuseReactionIndex
			);
			return;
		}

		DiscordCollectorUtils.sendReaction(
			packet,
			context,
			context.keycloakId!,
			validateInteraction,
			reactionsInfo.reactionIndex
		);
	});

	validateCollector.on("end", async () => {
		// Disable buttons instead of removing them
		disableRows([validateRow]);

		await validateMsg.edit({
			components: [validateRow]
		});
	});

	return [validateCollector];
}

export async function handleSellReactionCollector(context: PacketContext, packet: ReactionCollectorSellPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);

	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;

	const itemsReactions = packet.reactions.filter(reaction => reaction.type === ReactionCollectorSellItemReaction.name)
		.map(reaction => reaction.data) as ReactionCollectorSellItemReaction[];
	const refuseReactionIndex = packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorRefuseReaction.name);

	if (itemsReactions.length === 1) {
		return await validateSell(
			{
				packet, context
			},
			interaction,
			{
				reaction: itemsReactions[0],
				reactionIndex: packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorSellItemReaction.name),
				refuseReactionIndex
			},
			SELL_CONFIRMATION_LIFETIME.CORE_DEADLINE
		);
	}

	const mainEmbed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:sell.titleChoiceEmbed", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(i18n.t("commands:sell.sellIndication", { lng }));

	const refuseCustomId = "refuse";

	const mainEmbedRow = new ActionRowBuilder<StringSelectMenuBuilder>();
	const selectMenu = new StringSelectMenuBuilder()
		.setCustomId("sellSelectionMenu")
		.setPlaceholder(i18n.t("commands:sell.menuPlaceholder", { lng }));
	for (let i = 0; i < itemsReactions.length; i++) {
		const reaction = itemsReactions[i];
		selectMenu.addOptions(new StringSelectMenuOptionBuilder()
			.setLabel(DisplayUtils.getSimpleItemName(reaction.item, lng))
			.setValue(i.toString())
			.setDescription(
				i18n.t(
					reaction.item.category === ItemCategory.POTION && reaction.price === 0 ? "commands:sell.selectMenuDescThrow" : "commands:sell.selectMenuDescSell",
					{
						lng,
						value: reaction.price
					}
				)
			)
			.setEmoji(parseEmoji(DisplayUtils.getItemIcon(reaction.item))!));
	}

	selectMenu.addOptions(new StringSelectMenuOptionBuilder()
		.setLabel(i18n.t("commands:sell.cancel", { lng }))
		.setValue(refuseCustomId)
		.setEmoji(parseEmoji(CrowniclesIcons.collectors.refuse)!));

	mainEmbedRow.addComponents(selectMenu);

	const msg = (await interaction.editReply({
		embeds: [mainEmbed],
		components: [mainEmbedRow]
	}))!;

	let validateCollector: InteractionCollector<never>;
	let selectionClaimed = false;

	// Only the selection: when the selection expired, the confirmation buttons are displayed on the same message
	const selectCollector = msg.createMessageComponentCollector({
		componentType: ComponentType.StringSelect,
		time: DiscordCollectorUtils.getRemainingCollectorTime(packet)
	});

	selectCollector.on("collect", async (selectMenuInteraction: StringSelectMenuInteraction) => {
		if (selectMenuInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(selectMenuInteraction.user, selectMenuInteraction, lng);
			return;
		}

		/*
		 * Claimed before any await: a selection queued behind a slow acknowledgement would otherwise open a second
		 * confirmation with the same buttons on the command message, and confirming the displayed item could sell the other
		 * one (#5059). The selection collector keeps running, its end still stops the confirmation
		 */
		if (selectionClaimed) {
			return;
		}
		selectionClaimed = true;

		const selectionAcknowledged = await DiscordCollectorUtils.deferReply(selectMenuInteraction);

		mainEmbedRow.components.forEach(component => {
			component.setDisabled(true);
		});

		await DiscordCollectorUtils.editWithoutBlocking(msg, {
			embeds: [mainEmbed],
			components: [mainEmbedRow]
		});

		const selectedOption = selectMenuInteraction.values[0];

		if (selectedOption === refuseCustomId) {
			DiscordCollectorUtils.sendReaction(
				packet,
				context,
				context.keycloakId!,
				selectMenuInteraction,
				packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorRefuseReaction.name)
			);
			return;
		}

		// Reset the collector timer, so it doesn't end while the user is still choosing either to validate or refuse
		PacketUtils.sendPacketToBackend(context, makePacket(ReactionCollectorResetTimerPacketReq, { reactionCollectorId: packet.id }));

		const reaction = itemsReactions[parseInt(selectedOption, 10)];

		// An expired selection can no longer be answered: the confirmation then replaces the selection menu
		const confirmationInteraction = selectionAcknowledged ? selectMenuInteraction : interaction;

		validateCollector = (
			await validateSell(
				{
					packet, context
				},
				confirmationInteraction,
				{
					reaction,
					reactionIndex: packet.reactions.findIndex(packetReaction => JSON.stringify(packetReaction.data) === JSON.stringify(reaction)),
					refuseReactionIndex
				},
				SELL_CONFIRMATION_LIFETIME.SELECTION
			))![0] as unknown as InteractionCollector<never>;

		// The selection may have ended while the confirmation was being displayed: its end handler could not stop it then
		if (selectCollector.ended) {
			validateCollector.stop();
		}
	});

	selectCollector.on("end", async () => {
		mainEmbedRow.components.forEach(component => {
			component.setDisabled(true);
		});

		await msg.edit({
			components: [mainEmbedRow]
		});
		if (validateCollector && !validateCollector.ended) {
			validateCollector.stop();
		}
	});

	return [selectCollector];
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("sell"),
	getPacket,
	mainGuildCommand: false
};
