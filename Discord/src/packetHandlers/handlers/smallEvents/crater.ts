import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../../../utils/StringUtils";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { SmallEventCraterPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventCraterPacket";
import { SkyDisplayUtils } from "../../../utils/SkyDisplayUtils";

export default class CraterSmallEventHandler {
	@packetHandler(SmallEventCraterPacket)
	async smallEventCrater(context: PacketContext, packet: SmallEventCraterPacket): Promise<void> {
		const interaction = context.discord && DiscordCache.getInteraction(context.discord.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		const story = getRandomSmallEventText("smallEvents:crater.stories", lng, packet.sceneries, SkyDisplayUtils.getRoadParams(packet.road, lng));
		await interaction.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"crater",
					StringUtils.joinParagraphs([
						`${getRandomSmallEventIntro(lng, packet.sceneries)}${story}`,
						SkyDisplayUtils.formatLoot(packet.loot, lng),
						packet.questReward && SkyDisplayUtils.formatQuestReward(packet.questReward, lng)
					]),
					interaction.user,
					lng
				)
			]
		});
	}
}
