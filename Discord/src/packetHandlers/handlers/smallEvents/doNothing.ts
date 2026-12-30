import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { SmallEventDoNothingPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventDoNothingPacket";
import { getRandomSmallEventText } from "../../../utils/SmallEventUtils";

export default class DoNothingSmallEventHandler {
	@packetHandler(SmallEventDoNothingPacket)
	async smallEventDoNothing(context: PacketContext, packet: SmallEventDoNothingPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"doNothing",
					getRandomSmallEventText("smallEvents:doNothing.stories", interaction.userLanguage, packet.sceneries),
					interaction.user,
					interaction.userLanguage
				)
			]
		});
	}
}
