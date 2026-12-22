import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { SmallEventReputationPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventReputationPacket";

export default class ReputationSmallEventHandler {
	@packetHandler(SmallEventReputationPacket)
	async smallEventReputation(context: PacketContext, packet: SmallEventReputationPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		await interaction.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"reputation",
					getRandomSmallEventIntro(lng, packet.sceneries)
					+ getRandomSmallEventText(`smallEvents:reputation.${packet.tier}`, lng, packet.sceneries),
					interaction.user,
					lng
				)
			]
		});
	}
}
