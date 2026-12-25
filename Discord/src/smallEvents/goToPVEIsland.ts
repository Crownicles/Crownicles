import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { ReactionCollectorGoToPVEIslandPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorGoToPVEIsland";
import i18n from "../translations/i18n";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../utils/SmallEventUtils";
import { StringUtils } from "../utils/StringUtils";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";

export async function goToPVEIslandCollector(context: PacketContext, packet: ReactionCollectorGoToPVEIslandPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const data = packet.data.data;
	const lng = interaction!.userLanguage;

	// A frightened player does not dare to board: the fear replaces the question, and only refusing is offered
	const prompt = data.fearAffectionId
		? i18n.t("smallEvents:goToPVEIsland.fearful", {
			lng,
			affectionId: data.fearAffectionId
		})
		: i18n.t("smallEvents:goToPVEIsland.confirm", {
			lng,
			energy: data.energy.current,
			energyMax: data.energy.max
		});
	const embed = new CrowniclesSmallEventEmbed(
		"goToPVEIsland",
		StringUtils.joinParagraphs([
			getRandomSmallEventIntro(lng, packet.sceneries)
			+ getRandomSmallEventText(
				"smallEvents:goToPVEIsland.stories",
				lng,
				packet.sceneries,
				{
					priceText: i18n.t(`smallEvents:goToPVEIsland.price${data.price === 0 ? "Free" : "Money"}`, {
						lng,
						price: data.price
					})
				}
			),
			prompt
		]),
		interaction.user,
		lng
	);

	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, { acceptDisabled: Boolean(data.fearAffectionId) });
}
