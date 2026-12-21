import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import i18n from "../../../translations/i18n";
import { StringUtils } from "../../../utils/StringUtils";
import {
	baseDamage, withExtraDamage
} from "../../../utils/AlterationDisplayUtils";
import { SmallEventBonusGuildPVEIslandPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventBonusGuildPVEIslandPacket";

export default class BonusGuildPVEIslandSmallEventHandler {
	@packetHandler(SmallEventBonusGuildPVEIslandPacket)
	async smallEventBonusGuildPVEIsland(context: PacketContext, packet: SmallEventBonusGuildPVEIslandPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;
		const story = StringUtils.joinParagraphs([
			i18n.t(`smallEvents:bonusGuildPVEIsland.events.${packet.event}.intro`, { lng }),
			i18n.t(`smallEvents:bonusGuildPVEIsland.events.${packet.event}.${packet.result}.${packet.surrounding}`, {
				lng,
				amount: baseDamage(packet.amount, packet.extraDamage),
				emoteKey: packet.emoteKey
			})
		]);
		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"bonusGuildPVEIsland",
					withExtraDamage(story, packet.extraDamage, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
