import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import { SmallEventInfoFightPacket } from "../../../Lib/src/packets/smallEvents/SmallEventInfoFightPacket";
import i18n from "../translations/i18n";
import { getRandomSmallEventText } from "../utils/SmallEventUtils";

export async function infoFightResult(context: PacketContext, packet: SmallEventInfoFightPacket): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	const lng = interaction!.userLanguage;
	const intro = getRandomSmallEventText("smallEvents:infoFight.intro", lng, packet.sceneries);

	let description: string;

	if (packet.showHandednessInfo) {
		const handednessKey = packet.isLeftHanded ? "leftHanded" : "rightHanded";
		description = i18n.t(`smallEvents:infoFight.handednessDescription.${handednessKey}`, { lng });
	}
	else {
		description = getRandomSmallEventText("smallEvents:infoFight.fightActions", lng, packet.sceneries);
	}

	await interaction?.editReply({
		embeds: [
			new CrowniclesSmallEventEmbed(
				"infoFight",
				intro + description,
				interaction.user,
				lng
			)
		]
	});
}
