import { ICommand } from "../ICommand";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import {
	CommandDrinkPacketReq, CommandDrinkPacketRes, HealthPotionRelief
} from "../../../../Lib/src/packets/commands/CommandDrinkPacket";
import { DiscordCache } from "../../bot/DiscordCache";
import i18n from "../../translations/i18n";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import {
	ReactionCollectorCreationPacket,
	ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { ReactionCollectorDrinkReaction } from "../../../../Lib/src/packets/interaction/ReactionCollectorDrink";
import {
	minutesDisplayIntl, printTimeBeforeDate
} from "../../../../Lib/src/utils/TimeUtils";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import {
	escapeUsername, StringUtils
} from "../../utils/StringUtils";
import {
	formatActionAffection, formatHealthShare
} from "../../utils/AlterationDisplayUtils";
import {
	ActionRowBuilder,
	parseEmoji,
	StringSelectMenuBuilder,
	StringSelectMenuInteraction,
	StringSelectMenuOptionBuilder
} from "discord.js";
import { DiscordItemUtils } from "../../utils/DiscordItemUtils";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import { MessagesUtils } from "../../utils/MessagesUtils";
import {
	ItemConstants, ItemNature
} from "../../../../Lib/src/constants/ItemConstants";
import { Language } from "../../../../Lib/src/Language";

/**
 * Get the daily bonus packet to send to the server
 * @param interaction
 */
async function getPacket(interaction: CrowniclesInteraction): Promise<CommandDrinkPacketReq> {
	await interaction.deferReply();
	return makePacket(CommandDrinkPacketReq, {});
}

function drinkChoiceDescription(choice: ReactionCollectorDrinkReaction, lng: Language): string {
	const { cure } = choice;
	if (!cure) {
		return DiscordItemUtils.getPotionNatureDisplay(choice.potion, lng);
	}
	const affection = i18n.t(`models:alterations.names.${cure.affectionId}`, { lng });
	return cure.remainingAffectionId
		? i18n.t("commands:drink.previewPartial", {
			lng, affection, remaining: i18n.t(`models:alterations.names.${cure.remainingAffectionId}`, { lng })
		})
		: i18n.t("commands:drink.previewFull", {
			lng, affection
		});
}

function drinkChoiceName(choice: ReactionCollectorDrinkReaction, lng: Language): string {
	const name = DisplayUtils.getSimpleItemName({
		id: choice.potion.id, category: choice.potion.itemCategory
	}, lng);
	return choice.cure
		? i18n.t("commands:drink.doses", {
			lng, name, count: choice.cure.doses
		})
		: name;
}

export async function drinkAcceptCollector(context: PacketContext, packet: ReactionCollectorCreationPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;

	const potions = packet.reactions.filter(r => r.type === ReactionCollectorDrinkReaction.name).map(r => r.data as ReactionCollectorDrinkReaction);
	const refuseReactionIndex = packet.reactions.findIndex(r => r.type === ReactionCollectorRefuseReaction.name);

	if (potions.length === 1) {
		const [choice] = potions;
		const embed = new CrowniclesEmbed()
			.formatAuthor(
				i18n.t("commands:drink.collectorTitleOneObject", {
					pseudo: escapeUsername(interaction.user.displayName),
					lng
				}),
				interaction.user
			)
			.setDescription(choice.cure
				? StringUtils.joinLines([drinkChoiceName(choice, lng), drinkChoiceDescription(choice, lng)])
				: i18n.t("commands:drink.collectorDescOneObject", {
					lng,
					object: DisplayUtils.getItemDisplayWithStats(choice.potion, lng)
				}));

		return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, {
			indexes: {
				accept: packet.reactions.findIndex(r => r.type !== ReactionCollectorRefuseReaction.name),
				refuse: refuseReactionIndex
			}
		});
	}

	const embed = new CrowniclesEmbed()
		.formatAuthor(
			i18n.t("commands:drink.collectorTitle", {
				pseudo: escapeUsername(interaction.user.displayName),
				lng
			}),
			interaction.user
		)
		.setDescription(i18n.t("commands:drink.collectorDesc", { lng }));

	const stringSelectMenu = new StringSelectMenuBuilder()
		.setCustomId("drinkSelectionMenu")
		.setPlaceholder(i18n.t("commands:drink.menuPlaceholder", { lng }))
		.addOptions([
			...potions.map((reaction, i) => new StringSelectMenuOptionBuilder()
				.setEmoji(DisplayUtils.getItemIcon({
					id: reaction.potion.id,
					category: reaction.potion.itemCategory
				}))
				.setLabel(drinkChoiceName(reaction, lng))
				.setValue(i.toString(10))
				.setDescription(drinkChoiceDescription(reaction, lng))),
			new StringSelectMenuOptionBuilder()
				.setEmoji(parseEmoji(CrowniclesIcons.collectors.refuse)!)
				.setLabel(i18n.t("commands:drink.collectorRefuseOption", { lng }))
				.setValue(refuseReactionIndex.toString(10))
		]);

	const row = new ActionRowBuilder<StringSelectMenuBuilder>()
		.addComponents(stringSelectMenu);

	const msg = (await interaction.editReply({
		embeds: [embed],
		components: [row]
	}))!;

	const selectCollector = msg.createMessageComponentCollector({
		time: packet.endTime - Date.now()
	});

	selectCollector.on("collect", async (selectMenuInteraction: StringSelectMenuInteraction) => {
		if (selectMenuInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(selectMenuInteraction.user, selectMenuInteraction, lng);
			return;
		}

		await DiscordCollectorUtils.deferReply(selectMenuInteraction);

		const selectedOption = selectMenuInteraction.values[0];

		DiscordCollectorUtils.sendReaction(
			packet,
			context,
			context.keycloakId!,
			selectMenuInteraction,
			parseInt(selectedOption, 10)
		);
	});

	selectCollector.on("end", async () => {
		row.components.forEach(component => {
			component.setDisabled(true);
		});

		await msg.edit({ components: [row] });
	});

	return [selectCollector];
}

/**
 * The description of a drink: a remedy, a potion without effect or the effect of the potion
 */
function getDrinkDescriptionKey(packet: CommandDrinkPacketRes): string {
	if (packet.itemNature === ItemNature.REMEDY) {
		return "descriptionRemedy";
	}
	return packet.itemNature === ItemNature.NONE ? "descriptionNoBonus" : "description";
}

function formatDrinkEffect(packet: CommandDrinkPacketRes, lng: Language): string {
	if (packet.healthAffectionShare) {
		return formatHealthShare({
			...packet.healthAffectionShare, affected: packet.value
		}, lng);
	}
	return i18n.t(`commands:drink.${getDrinkDescriptionKey(packet)}`, {
		...packet.remedyDoses ? { count: packet.remedyDoses } : {},
		value: packet.itemNature === ItemNature.TIME_SPEEDUP ? minutesDisplayIntl(packet.value, lng) : packet.value,
		nature: ItemConstants.NATURE_ID_TO_NAME[packet.itemNature],
		lng
	});
}

function formatDrinkRelief(relief: HealthPotionRelief, lng: Language, mentionedId?: string): string {
	const duration = minutesDisplayIntl(relief.minutesSaved, lng);
	if ("ended" in relief) {
		return i18n.t("commands:drink.reliefEnded", {
			lng, duration, affectionId: relief.id
		});
	}
	if (mentionedId === relief.id && relief.endTime > Date.now()) {
		return i18n.t("commands:drink.reliefTimer", {
			lng, duration, time: printTimeBeforeDate(relief.endTime)
		});
	}
	return i18n.t("commands:drink.relief", {
		lng, duration, affection: formatActionAffection(relief, lng)
	});
}

export async function handleDrinkConsumePotion(context: PacketContext, packet: CommandDrinkPacketRes): Promise<void> {
	const interaction = MessagesUtils.getCurrentInteraction(context);
	if (!interaction) {
		return;
	}
	const lng = context.discord!.language;

	const isRemedy = packet.itemNature === ItemNature.REMEDY;
	await interaction.editReply({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t(isRemedy ? "commands:drink.titleRemedy" : "commands:drink.title", {
					pseudo: escapeUsername(interaction.user.displayName),
					lng
				}), interaction.user)
				.setDescription(StringUtils.joinLines([
					formatDrinkEffect(packet, lng),
					packet.relief && formatDrinkRelief(packet.relief, lng, packet.healthAffectionShare?.affectionId)
				]))
		]
	});
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("drink"),
	getPacket,
	mainGuildCommand: false
};
