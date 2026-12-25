import { ICommand } from "../ICommand";
import {
	ActionRowBuilder, bold, ButtonBuilder, ButtonInteraction, ButtonStyle, ComponentType, Message, MessageFlags
} from "discord.js";
import {
	makePacket, PacketContext
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { SlashCommandBuilderGenerator } from "../SlashCommandBuilderGenerator";
import {
	CommandRespawnPacketReq,
	CommandRespawnPacketRes,
	CommandRespawnWaitPacketRes
} from "../../../../Lib/src/packets/commands/CommandRespawnPacket";
import {
	ReactionCollectorRespawnData,
	ReactionCollectorRespawnPacket
} from "../../../../Lib/src/packets/interaction/ReactionCollectorRespawn";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import {
	asMilliseconds, asMinutes, millisecondsToSeconds, minutesToMilliseconds, printTimeBeforeDate
} from "../../../../Lib/src/utils/TimeUtils";
import { RespawnConstants } from "../../../../Lib/src/constants/RespawnConstants";
import { Constants } from "../../../../Lib/src/constants/Constants";
import { sendPacketAsNewCommand } from "../../utils/ClickCommandUtils";
import { sendInteractionNotForYou } from "../../utils/ErrorUtils";
import {
	ReactionCollectorAcceptReaction, ReactionCollectorRefuseReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { DiscordCache } from "../../bot/DiscordCache";
import i18n from "../../translations/i18n";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import {
	escapeUsername, StringUtils
} from "../../utils/StringUtils";
import { Language } from "../../../../Lib/src/Language";

/**
 * Get the respawn packet to send it to the server
 * @param interaction
 */
async function getPacket(interaction: CrowniclesInteraction): Promise<CommandRespawnPacketReq> {
	await interaction.deferReply({ flags: MessageFlags.Ephemeral });
	return makePacket(CommandRespawnPacketReq, {});
}

const RESPAWN_ACTIONS = {
	PREVIEW: "respawnPreview",
	ACCEPT: "accept",
	REFUSE: "refuse",
	EXPLAIN: "explainBill"
} as const;

export function respawnPreviewRow(lng: Language): ActionRowBuilder<ButtonBuilder> {
	return new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder()
		.setCustomId(RESPAWN_ACTIONS.PREVIEW)
		.setStyle(ButtonStyle.Secondary)
		.setEmoji(CrowniclesIcons.commands.respawn)
		.setLabel(i18n.t("commands:respawn.previewButton", { lng })));
}

export function collectRespawnPreview(message: Message, context: PacketContext): void {
	const { discord } = context;
	if (!discord || !context.keycloakId) {
		return;
	}
	const collector = message.createMessageComponentCollector({
		componentType: ComponentType.Button,
		time: Constants.MESSAGES.COLLECTOR_TIME
	});
	let opening = false;
	collector.on("collect", async click => {
		if (click.user.id !== discord.user) {
			await sendInteractionNotForYou(click.user, click, discord.language);
			return;
		}
		if (opening) {
			await DiscordCollectorUtils.deferUpdate(click);
			return;
		}
		opening = true;
		if (!await DiscordCollectorUtils.acknowledgeComponent(click, click.deferReply({ flags: MessageFlags.Ephemeral }))) {
			opening = false;
			return;
		}

		// Never edit the public report that caused the KO
		sendPacketAsNewCommand(context, CrowniclesInteraction.cast(click, discord.language), makePacket(CommandRespawnPacketReq, { previewOnly: true }));
		collector.stop();
	});
	collector.on("end", async () => {
		await DiscordCollectorUtils.editWithoutBlocking(message, { components: [] });
	});
}

function formatCharges(packet: CommandRespawnPacketRes | ReactionCollectorRespawnData, lng: Language): string {
	const preview = "fullRecoveryAt" in packet;
	return StringUtils.joinLines([
		i18n.t("commands:respawn.lostScore", {
			lng, count: packet.lostScore
		}),
		packet.repairBill > 0 && i18n.t("commands:respawn.repairBill", {
			lng, bill: packet.repairBill
		}),
		packet.repairBill > 0 && i18n.t(preview ? "commands:respawn.confirm.paid" : "commands:respawn.paidMoney", {
			lng, paid: packet.paidMoney
		}),
		packet.debtAdded > 0 && i18n.t("commands:respawn.debtAdded", {
			lng, debtAdded: packet.debtAdded
		}),
		packet.debtErased > 0 && i18n.t("commands:respawn.debtErased", {
			lng, debtErased: packet.debtErased
		}),
		packet.debt > 0 && i18n.t(preview ? "commands:respawn.confirm.debtTotal" : "commands:respawn.debt", {
			lng, debt: packet.debt
		})
	]);
}

export function buildRespawnSummary(packet: CommandRespawnPacketRes, lng: Language): string {
	return StringUtils.joinParagraphs([
		StringUtils.joinLines([
			i18n.t(packet.restedHealth > 0 ? "commands:respawn.healthWithRest" : "commands:respawn.health", {
				lng, health: packet.health, maxHealth: packet.maxHealth, rested: packet.restedHealth
			}),
			packet.alteration && i18n.t("commands:respawn.alteration", {
				lng,
				effectId: packet.alteration.effectId,
				duration: printTimeBeforeDate(Date.now() + minutesToMilliseconds(asMinutes(packet.alteration.duration)))
			})
		]),
		formatCharges(packet, lng)
	]);
}

/**
 * Answer /respawn, in the reply to the click of the confirmation when there was one, in the reply to the command otherwise
 */
async function replyToRespawn(context: PacketContext, reply: {
	titleKey: string;
	description: (lng: Language) => string;
}): Promise<void> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	const target = MessagesUtils.getButtonClick(context) ?? interaction;
	await target.editReply({
		components: [],
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t(reply.titleKey, {
					lng, pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(reply.description(lng))
		]
	});
}

/**
 * Handle the response to the respawn
 * @param packet
 * @param context
 */
export async function handleCommandRespawnPacketRes(packet: CommandRespawnPacketRes, context: PacketContext): Promise<void> {
	await replyToRespawn(context, {
		titleKey: "commands:respawn.title",
		description: lng => StringUtils.joinParagraphs([
			i18n.t("commands:respawn.description", { lng }),
			buildRespawnSummary(packet, lng)
		])
	});
}

/**
 * A Discord timestamp counts in seconds
 */
function toDiscordTimestamp(epochMilliseconds: number): number {
	return Math.floor(millisecondsToSeconds(asMilliseconds(epochMilliseconds)));
}

/**
 * What coming back now gives back and costs, and when the rest gives back the whole health
 * @param data
 * @param lng
 */
export function buildRespawnConfirmation(data: ReactionCollectorRespawnData, lng: Language): string {
	const resting = data.fullRecoveryAt > Date.now();
	return StringUtils.joinParagraphs([
		StringUtils.joinLines([
			i18n.t("commands:respawn.confirm.health", {
				lng, health: data.health, maxHealth: data.maxHealth
			}),
			i18n.t(resting ? "commands:respawn.confirm.fullRecovery" : "commands:respawn.confirm.ready", {
				lng, fullRecoveryAt: toDiscordTimestamp(data.fullRecoveryAt)
			}),
			i18n.t("commands:respawn.confirm.restart", { lng }),
			data.alterationId && i18n.t("commands:respawn.alterationPreview", {
				lng, effectId: data.alterationId
			})
		]),
		StringUtils.joinLines([
			bold(i18n.t("commands:respawn.confirm.costTitle", { lng })),
			formatCharges(data, lng)
		]),
		StringUtils.joinLines([
			resting && i18n.t("commands:respawn.confirm.restHint", { lng }),
			data.debt > 0 && i18n.t("commands:respawn.confirm.frozen", { lng })
		])
	]);
}

function confirmationRow(data: ReactionCollectorRespawnData, lng: Language): ActionRowBuilder<ButtonBuilder> {
	const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
		new ButtonBuilder()
			.setCustomId(RESPAWN_ACTIONS.ACCEPT)
			.setStyle(ButtonStyle.Primary)
			.setEmoji(CrowniclesIcons.commands.respawn)
			.setLabel(i18n.t("commands:respawn.confirm.accept", {
				lng, health: data.health
			})),
		new ButtonBuilder()
			.setCustomId(RESPAWN_ACTIONS.REFUSE)
			.setStyle(ButtonStyle.Secondary)
			.setLabel(i18n.t(data.fullRecoveryAt > Date.now() ? "commands:respawn.confirm.refuse" : "commands:respawn.confirm.cancel", { lng }))
	);
	if (data.repairBill > 0) {
		row.addComponents(new ButtonBuilder()
			.setCustomId(RESPAWN_ACTIONS.EXPLAIN)
			.setStyle(ButtonStyle.Secondary)
			.setLabel(i18n.t("commands:respawn.confirm.why", { lng })));
	}
	return row;
}

async function explainRepairBill(click: ButtonInteraction, lng: Language): Promise<void> {
	await click.reply({
		flags: MessageFlags.Ephemeral,
		content: i18n.t("commands:respawn.confirm.explanation", {
			lng, count: RespawnConstants.REPAIR_BILL_MEMORY_BIG_EVENTS
		})
	});
}

/**
 * Answer the clicks on the confirmation: explain the bill as often as asked, but send a single choice to Core
 */
function createRespawnClickHandler(
	interaction: CrowniclesInteraction,
	sendChoice: (click: ButtonInteraction, reactionIndex: number) => void,
	{ reactions }: ReactionCollectorRespawnPacket
): (click: ButtonInteraction) => Promise<void> {
	const lng = interaction.userLanguage;
	let answered = false;
	return async click => {
		if (click.user.id !== interaction.user.id) {
			await sendInteractionNotForYou(click.user, click, lng);
			return;
		}
		if (click.customId === RESPAWN_ACTIONS.EXPLAIN) {
			await explainRepairBill(click, lng);
			return;
		}
		if (answered) {
			await DiscordCollectorUtils.deferUpdate(click);
			return;
		}
		answered = true;
		if (!await DiscordCollectorUtils.deferUpdate(click)) {
			answered = false;
			return;
		}
		const reaction = click.customId === RESPAWN_ACTIONS.ACCEPT ? ReactionCollectorAcceptReaction : ReactionCollectorRefuseReaction;
		sendChoice(click, reactions.findIndex(entry => entry.type === reaction.name));
	};
}

/**
 * Keep the quote private and let the player inspect the cost without confirming it.
 * @param context
 * @param packet
 */
export async function createRespawnCollector(context: PacketContext, packet: ReactionCollectorRespawnPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interactionId = context.discord?.interaction;
	const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
	if (!interaction || !context.keycloakId) {
		return null;
	}
	const { keycloakId } = context;
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:respawn.confirm.title", {
			lng, pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(buildRespawnConfirmation(packet.data.data, lng));
	const message = await interaction.editReply({
		embeds: [embed],
		components: [confirmationRow(packet.data.data, lng)]
	});
	if (!message) {
		return null;
	}
	const collector = message.createMessageComponentCollector({
		componentType: ComponentType.Button,
		time: DiscordCollectorUtils.getRemainingCollectorTime(packet)
	});
	collector.on("collect", createRespawnClickHandler(interaction, (click, reactionIndex) => {
		DiscordCollectorUtils.sendReaction(packet, context, keycloakId, click, reactionIndex);
	}, packet));
	collector.on("end", async () => {
		await interaction.editReply({ components: [] });
	});
	return [collector];
}

/**
 * The player stays down to rest
 * @param packet
 * @param context
 */
export async function handleCommandRespawnWaitPacketRes(packet: CommandRespawnWaitPacketRes, context: PacketContext): Promise<void> {
	await replyToRespawn(context, {
		titleKey: "commands:respawn.wait.title",
		description: lng => {
			if (packet.quoteChanged) {
				return i18n.t("commands:respawn.confirm.changed", { lng });
			}
			return i18n.t(packet.fullRecoveryAt > Date.now() ? "commands:respawn.wait.description" : "commands:respawn.wait.ready", {
				lng, fullRecoveryAt: toDiscordTimestamp(packet.fullRecoveryAt)
			});
		}
	});
}

export const commandInfo: ICommand = {
	slashCommandBuilder: SlashCommandBuilderGenerator.generateBaseCommand("respawn"),
	getPacket,
	mainGuildCommand: false
};
