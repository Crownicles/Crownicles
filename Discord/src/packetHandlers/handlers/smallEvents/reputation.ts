import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../../../utils/StringUtils";
import { getRandomSmallEventIntro } from "../../../utils/SmallEventUtils";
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
					getRandomSmallEventIntro(lng)
					+ StringUtils.getRandomTranslation(`smallEvents:reputation.${packet.tier}`, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
