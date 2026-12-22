import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	baseMoney, withMoneyBlessing
} from "../../../utils/MoneyDisplayUtils";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { StringUtils } from "../../../utils/StringUtils";
import { CrowniclesIcons } from "../../../../../Lib/src/CrowniclesIcons";
import { SmallEventUltimateFoodMerchantPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventUltimateFoodMerchantPacket";
import { Language } from "../../../../../Lib/src/Language";

/**
 * Build the ultimate food merchant small event description (intro + story + reward)
 */
export function buildUltimateFoodMerchantDescription(packet: SmallEventUltimateFoodMerchantPacket, lng: Language): string {
	const story = getRandomSmallEventIntro(lng, packet.sceneries)
		+ getRandomSmallEventText("smallEvents:ultimateFoodMerchant.stories", lng, packet.sceneries)
		+ StringUtils.getRandomTranslation(`smallEvents:ultimateFoodMerchant.rewards.${packet.interactionName}`, lng, {
			count: baseMoney(packet.amount, packet.moneyBlessingBonus),
			moneyEmote: CrowniclesIcons.unitValues.money
		});
	return withMoneyBlessing(story, packet.moneyBlessingBonus, lng);
}

export default class UltimateFoodMerchantSmallEventHandler {
	@packetHandler(SmallEventUltimateFoodMerchantPacket)
	async smallEventUltimateFoodMerchant(context: PacketContext, packet: SmallEventUltimateFoodMerchantPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		await interaction.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"ultimateFoodMerchant",
					buildUltimateFoodMerchantDescription(packet, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
