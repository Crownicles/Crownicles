import { ReactionCollectorShopSmallEventPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorShopSmallEvent";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { MessagesUtils } from "../utils/MessagesUtils";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../utils/StringUtils";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import { RandomUtils } from "../../../Lib/src/utils/RandomUtils";
import { DisplayUtils } from "../utils/DisplayUtils";
import i18n from "../translations/i18n";
import { StringConstants } from "../../../Lib/src/constants/StringConstants";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import { Language } from "../../../Lib/src/Language";
import { ReactionCollectorAnyShopSmallEventData } from "../../../Lib/src/packets/interaction/ReactionCollectorAnyShopSmallEvent";
import { getRandomSmallEventText } from "../utils/SmallEventUtils";

/**
 * How the merchant justifies the price they changed for what they heard of the player, if they did
 */
export function getShopKarmaReaction(data: ReactionCollectorAnyShopSmallEventData, lng: Language): string {
	return data.karmaReaction ? StringUtils.getRandomTranslation(`smallEvents:shop.karmaReactions.${data.karmaReaction}`, lng) : "";
}

/**
 * Send the initial embed for this small event
 * @param packet
 * @param context
 */
export async function smallShopCollector(context: PacketContext, packet: ReactionCollectorShopSmallEventPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const lng = interaction!.userLanguage;
	const data = packet.data.data;
	const gender = RandomUtils.crowniclesRandom.bool() ? StringConstants.SEX.MALE : StringConstants.SEX.FEMALE;
	const name = StringUtils.getRandomTranslation("smallEvents:shop.names", lng, { context: gender.short });

	const embed = new CrowniclesSmallEventEmbed(
		"shop",
		getRandomSmallEventText("smallEvents:shop.intro", lng, packet.sceneries, {
			context: gender.short,
			name
		})
		+ getShopKarmaReaction(data, lng)
		+ StringUtils.getRandomTranslation("smallEvents:shop.end", lng, {
			item: DisplayUtils.getItemDisplayWithStats(data.item, lng),
			price: data.price,
			type: `${CrowniclesIcons.itemCategories[data.item.itemCategory]}${i18n.tArray("smallEvents:shop.types", {
				lng
			})[data.item.itemCategory]}`
		}),
		interaction.user,
		lng
	);

	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context);
}

export async function baseFunctionHandler(context: PacketContext, translationKey: string): Promise<void> {
	const originalInteraction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!originalInteraction) {
		return;
	}
	await MessagesUtils.editClickReply(context, {
		embeds: [
			new CrowniclesSmallEventEmbed(
				"shop",
				StringUtils.getRandomTranslation(translationKey, originalInteraction.userLanguage),
				MessagesUtils.getClickUser(context) ?? originalInteraction.user,
				originalInteraction.userLanguage
			)
		]
	});
}
