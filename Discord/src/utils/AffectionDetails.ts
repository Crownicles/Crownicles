import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, ComponentType, Message, MessageFlags
} from "discord.js";
import { Constants } from "../../../Lib/src/constants/Constants";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { Language } from "../../../Lib/src/Language";
import { CrowniclesLogger } from "../../../Lib/src/logs/CrowniclesLogger";
import { AffectionSheet } from "../../../Lib/src/types/AffectionSheet";
import { CrowniclesEmbed } from "../messages/CrowniclesEmbed";
import type {
	CrowniclesInteraction, CrowniclesResponseOptions
} from "../messages/CrowniclesInteraction";
import i18n from "../translations/i18n";
import { formatAffectionSheet } from "./AlterationDisplayUtils";
import { sendInteractionNotForYou } from "./ErrorUtils";
import { escapeUsername } from "./StringUtils";

export const REMEDIES_BUTTON_ID = "heal";

export function createRemediesButton(lng: Language): ButtonBuilder {
	return new ButtonBuilder()
		.setCustomId(REMEDIES_BUTTON_ID)
		.setLabel(i18n.t("commands:report.city.heal.button", { lng }))
		.setEmoji(CrowniclesIcons.affectionSheet.heal)
		.setStyle(ButtonStyle.Secondary);
}

export async function showRemedies(click: ButtonInteraction, sheet: AffectionSheet, lng: Language): Promise<void> {
	await click.reply({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:report.healTitle", {
					lng, pseudo: escapeUsername(click.user.displayName)
				}), click.user)
				.setDescription(formatAffectionSheet(sheet, lng))
		],
		flags: MessageFlags.Ephemeral
	});
}

export function remediesRow(lng: Language): ActionRowBuilder<ButtonBuilder> {
	return new ActionRowBuilder<ButtonBuilder>().addComponents(createRemediesButton(lng));
}

type AffectionMessage = Pick<CrowniclesResponseOptions, "content" | "embeds" | "components">;

export async function sendWithRemedies(
	interaction: CrowniclesInteraction,
	sheet: AffectionSheet | undefined,
	options: AffectionMessage,
	send: (options: AffectionMessage) => Promise<Message | null>
): Promise<void> {
	const lng = interaction.userLanguage;
	const message = await send({
		...options,
		...sheet ? { components: [remediesRow(lng)] } : {}
	});
	if (message && sheet) {
		collectRemedies(message, sheet, interaction.user.id, lng);
	}
}

/** Only for messages whose sole action is to inspect the remedies. */
export function collectRemedies(message: Message, sheet: AffectionSheet, ownerId: string, lng: Language): void {
	const collector = message.createMessageComponentCollector({
		componentType: ComponentType.Button,
		time: Constants.MESSAGES.COLLECTOR_TIME
	});
	collector.on("collect", async click => {
		if (click.user.id !== ownerId) {
			await sendInteractionNotForYou(click.user, click, lng);
			return;
		}
		await showRemedies(click, sheet, lng);
	});
	collector.on("end", async () => {
		await message.edit({ components: [] })
			.catch(error => CrowniclesLogger.warn(`Could not remove remedies button: ${error}`));
	});
}
