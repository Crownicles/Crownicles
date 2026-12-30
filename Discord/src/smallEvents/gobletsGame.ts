import { ReactionCollectorGobletsGamePacket } from "../../../Lib/src/packets/interaction/ReactionCollectorGobletsGame";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import { getRandomSmallEventIntro } from "../utils/SmallEventUtils";
import i18n from "../translations/i18n";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	CrowniclesButtonReaction, CrowniclesButtonReactionMessage
} from "../messages/CrowniclesButtonReactionMessage";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { Language } from "../../../Lib/src/Language";
import { getChoiceLabel } from "../utils/MaskedChoicesUtils";

/**
 * Get the reactions for the goblet game (each goblet = one strategy)
 * @param lng
 * @param choicesMasked - Whether the affection of the player hides the descriptions of the goblets
 */
function getGobletsGameReactions(lng: Language, choicesMasked: boolean | undefined): CrowniclesButtonReaction[] {
	const reactions: CrowniclesButtonReaction[] = [];
	for (const [customId, emote] of Object.entries(CrowniclesIcons.goblets)) {
		reactions.push({
			customId,
			emote,
			description: getChoiceLabel(i18n.t(`smallEvents:gobletsGame.goblets.${customId}.description`, { lng }), choicesMasked, lng)
		});
	}
	return reactions;
}

/**
 * Send the goblet game message
 * @param context
 * @param packet
 */
export async function gobletsGameCollector(context: PacketContext, packet: ReactionCollectorGobletsGamePacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction.userLanguage;

	return await new CrowniclesButtonReactionMessage(interaction, {
		reactions: getGobletsGameReactions(lng, packet.data.data.choicesMasked),
		embed: new CrowniclesSmallEventEmbed(
			"gobletsGame",
			`${getRandomSmallEventIntro(lng, packet.sceneries)}${i18n.t("smallEvents:gobletsGame.intro", { lng })}`,
			interaction.user,
			lng
		),
		packet,
		context,
		canEndReact: true
	}).send();
}
