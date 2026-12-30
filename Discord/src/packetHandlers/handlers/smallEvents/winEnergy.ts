import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { SmallEventWinEnergyPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventWinEnergyPacket";

export default class WinEnergySmallEventHandler {
	@packetHandler(SmallEventWinEnergyPacket)
	async smallEventWinEnergy(context: PacketContext, packet: SmallEventWinEnergyPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;
		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"winEnergy",
					getRandomSmallEventIntro(lng, packet.sceneries) + getRandomSmallEventText("smallEvents:winEnergy.stories", lng, packet.sceneries),
					interaction.user,
					lng
				)
			]
		});
	}
}
