import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	baseMoney, withMoneyBlessing
} from "../../../utils/MoneyDisplayUtils";
import {
	getGearReplacements, getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { SmallEventClassPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventClassPacket";

export default class ClassSmallEventHandler {
	@packetHandler(SmallEventClassPacket)
	async smallEventClass(context: PacketContext, packet: SmallEventClassPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		const story = getRandomSmallEventIntro(lng, packet.sceneries)
			+ getRandomSmallEventText(`smallEvents:class.${packet.classKind}.${packet.interactionName}`, lng, packet.sceneries, {
				amount: baseMoney(packet.amount, packet.moneyBlessingBonus),
				...getGearReplacements(packet.gear)
			});
		await interaction.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"class",
					withMoneyBlessing(story, packet.moneyBlessingBonus, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
