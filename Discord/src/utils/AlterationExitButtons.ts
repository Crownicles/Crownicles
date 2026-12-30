import {
	ActionRowBuilder, ButtonBuilder, ButtonInteraction, ButtonStyle, Message
} from "discord.js";
import {
	CrowniclesPacket, makePacket, PacketContext
} from "../../../Lib/src/packets/CrowniclesPacket";
import {
	ACTIVITY_EXITS, ActivityExit
} from "../../../Lib/src/constants/AlterationConstants";
import {
	CommandReportSetOffPacketReq, CommandReportUseTokensPacketReq, CommandReportWakeUpPacketReq
} from "../../../Lib/src/packets/commands/CommandReportPacket";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { Constants } from "../../../Lib/src/constants/Constants";
import { Language } from "../../../Lib/src/Language";
import i18n from "../translations/i18n";
import { PacketUtils } from "./PacketUtils";
import { DiscordCollectorUtils } from "./DiscordCollectorUtils";
import {
	ComponentsEdit, sendInteractionNotForYou
} from "./ErrorUtils";
import { CrowniclesLogger } from "../../../Lib/src/logs/CrowniclesLogger";

/**
 * The button of a way out of an activity, and the request it sends to Core
 */
type ExitButton = {
	emoji: string;
	labelKey: string;
	request: () => CrowniclesPacket;
};

const EXIT_BUTTON_ID_PREFIX = "alterationExit_";

/**
 * The button of each exit of an activity offered by a refusal: the single mapping exit → action. Core only offers the
 * exits the player can take right now (see OFFERED_EXITS in Core)
 */
const EXIT_BUTTONS: Readonly<Partial<Record<ActivityExit, ExitButton>>> = {
	[ACTIVITY_EXITS.TOKENS]: {
		emoji: CrowniclesIcons.unitValues.token,
		labelKey: "models:alterations.exits.tokens",
		request: () => makePacket(CommandReportUseTokensPacketReq, {})
	},
	[ACTIVITY_EXITS.FORCED_WAKE]: {
		emoji: CrowniclesIcons.effects.tired,
		labelKey: "models:alterations.exits.forcedWake",
		request: () => makePacket(CommandReportWakeUpPacketReq, {})
	},
	[ACTIVITY_EXITS.SET_OFF]: {
		emoji: CrowniclesIcons.effects.slow,
		labelKey: "models:alterations.exits.setOff",
		request: () => makePacket(CommandReportSetOffPacketReq, {})
	}
};

/**
 * The row of the exit buttons of a refusal, null when no offered exit has a button
 * @param exits - The exits Core offers
 * @param lng
 */
export function buildExitButtonsRow(exits: readonly ActivityExit[] | undefined, lng: Language): ActionRowBuilder<ButtonBuilder> | null {
	const buttons = (exits ?? []).flatMap(exit => {
		const exitButton = EXIT_BUTTONS[exit];
		return exitButton
			? [
				new ButtonBuilder()
					.setCustomId(`${EXIT_BUTTON_ID_PREFIX}${exit}`)
					.setLabel(i18n.t(exitButton.labelKey, { lng }))
					.setEmoji(exitButton.emoji)
					.setStyle(ButtonStyle.Primary)
			]
			: [];
	});
	return buttons.length > 0 ? new ActionRowBuilder<ButtonBuilder>().addComponents(buttons) : null;
}

/**
 * The request of the exit whose button was clicked, null for any other button
 * @param customId
 */
function getExitRequest(customId: string): CrowniclesPacket | null {
	if (!customId.startsWith(EXIT_BUTTON_ID_PREFIX)) {
		return null;
	}
	const exit = customId.slice(EXIT_BUTTON_ID_PREFIX.length) as ActivityExit;
	return EXIT_BUTTONS[exit]?.request() ?? null;
}

/**
 * Send the request of the exit the player clicks on, once
 * @param message - The refusal showing the exit buttons
 * @param row
 * @param refusal - The context of the refused command, answered by the exit, and the language of the player
 * @param edit - How to edit the refusal, which is ephemeral
 */
export function collectExitButtons(message: Message, row: ActionRowBuilder<ButtonBuilder>, refusal: {
	context: PacketContext;
	lng: Language;
}, edit: ComponentsEdit): void {
	const {
		context, lng
	} = refusal;
	const collector = message.createMessageComponentCollector({
		time: Constants.MESSAGES.COLLECTOR_TIME
	});

	// A second click can arrive while the first one is being acknowledged
	let answered = false;
	collector.on("collect", async (buttonInteraction: ButtonInteraction) => {
		if (buttonInteraction.user.id !== context.discord?.user) {
			await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
			return;
		}
		if (answered) {
			await DiscordCollectorUtils.deferUpdate(buttonInteraction);
			return;
		}
		answered = true;
		const request = getExitRequest(buttonInteraction.customId);
		row.components.forEach(button => button.setDisabled(true));
		await DiscordCollectorUtils.updateComponentMessage(buttonInteraction, { components: [row] });
		collector.stop();
		if (request) {
			PacketUtils.sendPacketToBackend(context, request);
		}
	});

	collector.on("end", async () => {
		row.components.forEach(button => button.setDisabled(true));
		await edit({ components: [row] })
			.catch(error => CrowniclesLogger.warn(`Could not disable exit buttons: ${error}`));
	});
}
