import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { SmallEventFindPotionPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventFindPotionPacket";

export default class FindPotionSmallEventHandler {
	@packetHandler(SmallEventFindPotionPacket)
	async smallEventFindPotion(context: PacketContext, packet: SmallEventFindPotionPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;
		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"findPotion",
					getRandomSmallEventIntro(lng, packet.sceneries)
					+ getRandomSmallEventText("smallEvents:findPotion.stories", lng, packet.sceneries),
					interaction.user,
					lng
				)
			]
		});
	}
}
