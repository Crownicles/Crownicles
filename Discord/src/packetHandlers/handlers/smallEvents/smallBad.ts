import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../../../utils/StringUtils";
import { getRandomSmallEventIntro } from "../../../utils/SmallEventUtils";
import {
	formatDamage, withDamageCause
} from "../../../utils/AlterationDisplayUtils";
import {
	SmallEventBadIssue, SmallEventSmallBadPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventSmallBadPacket";
import i18n from "../../../translations/i18n";

export default class SmallBadSmallEventHandler {
	@packetHandler(SmallEventSmallBadPacket)
	async smallEventSmallBad(context: PacketContext, packet: SmallEventSmallBadPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;
		const amountDisplay = packet.issue === SmallEventBadIssue.TIME
			? i18n.formatDuration(packet.amount, lng)
			: formatDamage(packet.amount, packet.extraDamage, lng);

		// For TIME issue, choose translation key based on effectId
		let translationKey = `smallEvents:smallBad.${packet.issue}.stories`;
		if (packet.issue === SmallEventBadIssue.TIME && packet.effectId) {
			translationKey = `smallEvents:smallBad.${packet.issue}.${packet.effectId}.stories`;
		}

		const story = getRandomSmallEventIntro(lng) + StringUtils.getRandomTranslation(translationKey, lng, { amount: amountDisplay });
		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"smallBad",
					withDamageCause(story, packet.extraDamage, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
