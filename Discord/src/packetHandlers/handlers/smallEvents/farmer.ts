import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { StringUtils } from "../../../utils/StringUtils";
import { SmallEventFarmerPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventFarmerPacket";
import { Language } from "../../../../../Lib/src/Language";

/**
 * Build the farmer small event description (intro + story + reward)
 */
export function buildFarmerDescription(packet: Pick<SmallEventFarmerPacket, "interactionName" | "amount" | "sceneries">, lng: Language): string {
	return getRandomSmallEventIntro(lng, packet.sceneries)
		+ getRandomSmallEventText("smallEvents:farmer.stories", lng, packet.sceneries)
		+ StringUtils.getRandomTranslation(`smallEvents:farmer.rewards.${packet.interactionName}`, lng, { count: packet.amount });
}

export default class FarmerSmallEventHandler {
	@packetHandler(SmallEventFarmerPacket)
	async smallEventFarmer(context: PacketContext, packet: SmallEventFarmerPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;

		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"farmer",
					buildFarmerDescription(packet, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
