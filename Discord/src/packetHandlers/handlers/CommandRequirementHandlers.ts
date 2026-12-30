import type {
	ActionRowBuilder, ButtonBuilder, Message, User
} from "discord.js";
import { packetHandler } from "../PacketHandler";
import { RequirementEffectPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementEffectPacket";
import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	ComponentsEdit, editEphemeralReply, effectsErrorTextValue, replyEphemeralErrorMessage, replyEphemerally
} from "../../utils/ErrorUtils";
import { RequirementGuildNeededPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementGuildNeededPacket";
import { DiscordCache } from "../../bot/DiscordCache";
import i18n from "../../translations/i18n";
import { RequirementGuildRolePacket } from "../../../../Lib/src/packets/commands/requirements/RequirementGuildRolePacket";
import { RequirementLevelPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementLevelPacket";
import { RequirementRightPacket } from "../../../../Lib/src/packets/commands/requirements/RequirementRightPacket";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import { RequirementWherePacket } from "../../../../Lib/src/packets/commands/requirements/RequirementWherePacket";
import { RequirementOracleNotMetPacket } from "../../../../Lib/src/packets/commands/CommandBlessingPacket";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { DisplayUtils } from "../../utils/DisplayUtils";
import { CrowniclesInteraction } from "../../messages/CrowniclesInteraction";
import {
	buildExitButtonsRow, collectExitButtons
} from "../../utils/AlterationExitButtons";
import { formatSheetDuration } from "../../utils/AlterationDisplayUtils";
import {
	collectRemedies, remediesRow
} from "../../utils/AffectionDetails";
import { StringUtils } from "../../utils/StringUtils";
import { Language } from "../../../../Lib/src/Language";

/**
 * Interaction answered with an effect error, and whether its deferred reply belongs to that answer and can be replaced
 */
type EffectReplyTarget = {
	interaction: CrowniclesInteraction | null;
	ownsDeferredReply: boolean;
};

type RefusalAction = {
	row: ActionRowBuilder<ButtonBuilder>;
	collect: (message: Message, ownerId: string, edit: ComponentsEdit) => void;
};

function getRefusalAction(context: PacketContext, packet: RequirementEffectPacket, clickUser: User | null, lng: Language): RefusalAction | null {
	// Exits act for the command author, not another player answering it (e.g. the buyer of a pet).
	const exitsRow = !clickUser || clickUser.id === context.discord?.user ? buildExitButtonsRow(packet.exits, lng) : null;
	if (exitsRow) {
		return {
			row: exitsRow,
			collect: (message, _ownerId, edit) => collectExitButtons(message, exitsRow, {
				context, lng
			}, edit)
		};
	}
	const { affectionSheet } = packet;
	if (!packet.affectionRefusal || !affectionSheet) {
		return null;
	}
	return {
		row: remediesRow(affectionSheet, lng),
		collect: (message, ownerId, edit) => collectRemedies(message, affectionSheet, {
			ownerId, lng
		}, edit)
	};
}

/**
 * Explain just the restriction relevant to the refused action.
 * @param packet
 * @param alterationDescription - The activity or the state and its remaining time
 * @param lng
 */
function buildRefusalDescription(packet: RequirementEffectPacket, alterationDescription: string, lng: Language): string {
	if (!packet.affectionRefusal) {
		return alterationDescription;
	}
	return StringUtils.joinParagraphs([
		i18n.t(`error:alterationRefusals.${packet.affectionRefusal.flag}.${packet.affectionRefusal.action}`, {
			lng,
			affectionId: packet.currentEffectId
		}),
		packet.affectionSheet && formatSheetDuration(packet.affectionSheet, lng)
	]);
}

export default class CommandRequirementHandlers {
	/**
	 * Shared helper: fetches the interaction from cache, checks it exists,
	 * then replies with a translated ephemeral error message.
	 */
	private static async replyRequirementError(
		context: PacketContext,
		translationKey: string,
		translationParams?: Record<string, unknown>
	): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		await replyEphemeralErrorMessage(
			context,
			interaction,
			i18n.t(translationKey, {
				lng: interaction.userLanguage, ...translationParams
			})
		);
	}

	/**
	 * A click that could not be acknowledged accepts no answer: the effect then follows up the command, whose reply holds
	 * the collector and is kept
	 */
	private static getEffectReplyTarget(context: PacketContext): EffectReplyTarget {
		const buttonClick = MessagesUtils.getButtonClick(context);
		if (buttonClick) {
			return {
				interaction: buttonClick, ownsDeferredReply: true
			};
		}
		return {
			interaction: DiscordCache.getInteraction(context.discord!.interaction),
			ownsDeferredReply: !context.discord!.buttonInteraction
		};
	}

	@packetHandler(RequirementEffectPacket)
	async requirementEffect(context: PacketContext, packet: RequirementEffectPacket): Promise<void> {
		const {
			interaction, ownsDeferredReply
		} = CommandRequirementHandlers.getEffectReplyTarget(context);
		const lng = context.discord!.language!;

		const effectsText = effectsErrorTextValue(await DisplayUtils.getEscapedUsername(context.keycloakId!, lng), lng, true, packet.currentEffectId, packet.remainingTime);
		if (!interaction) {
			return;
		}

		const clickUser = MessagesUtils.getClickUser(context);
		const author = clickUser ?? interaction.user;
		const action = getRefusalAction(context, packet, clickUser, lng);
		const message = await replyEphemerally(interaction, {
			embeds: [
				new CrowniclesEmbed()
					.setErrorColor()
					.formatAuthor(effectsText.title, author)
					.setDescription(buildRefusalDescription(packet, effectsText.description, lng))
			],
			...action ? { components: [action.row] } : {}
		}, ownsDeferredReply);
		if (message) {
			action?.collect(message, author.id, options => editEphemeralReply(interaction, message, options));
		}
	}

	@packetHandler(RequirementGuildNeededPacket)
	async requirementGuildNeeded(context: PacketContext, _packet: RequirementGuildNeededPacket): Promise<void> {
		await CommandRequirementHandlers.replyRequirementError(context, "error:notInAGuild");
	}

	@packetHandler(RequirementGuildRolePacket)
	async requirementGuildRole(context: PacketContext, _packet: RequirementGuildRolePacket): Promise<void> {
		await CommandRequirementHandlers.replyRequirementError(context, "error:notAuthorizedError");
	}

	@packetHandler(RequirementLevelPacket)
	async requirementLevel(context: PacketContext, packet: RequirementLevelPacket): Promise<void> {
		await CommandRequirementHandlers.replyRequirementError(context, "error:levelTooLow", { level: packet.requiredLevel });
	}

	@packetHandler(RequirementRightPacket)
	static async requirementRight(context: PacketContext, _packet: RequirementRightPacket): Promise<void> {
		await CommandRequirementHandlers.replyRequirementError(context, "error:notAuthorizedRight");
	}

	@packetHandler(RequirementWherePacket)
	async requirementWhere(context: PacketContext, _packet: RequirementWherePacket): Promise<void> {
		const interaction = MessagesUtils.getCurrentInteraction(context);
		await replyEphemeralErrorMessage(context, interaction, i18n.t("error:commandNotAvailableHere", { lng: interaction.userLanguage }));
	}

	@packetHandler(RequirementOracleNotMetPacket)
	async requirementOracleNotMet(context: PacketContext, _packet: RequirementOracleNotMetPacket): Promise<void> {
		const interaction = MessagesUtils.getCurrentInteraction(context);
		await replyEphemeralErrorMessage(context, interaction, i18n.t("error:oracleNotMet", { lng: interaction.userLanguage }));
	}
}
