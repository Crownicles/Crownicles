import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getGearReplacements, getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import {
	formatDamage, withDamageCause
} from "../../../utils/AlterationDisplayUtils";
import { SmallEventBigBadPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventBigBadPacket";
import { SmallEventBigBadKind } from "../../../../../Lib/src/types/SmallEventBigBadKind";
import { CrowniclesIcons } from "../../../../../Lib/src/CrowniclesIcons";

export default class BigBadSmallEventHandler {
	@packetHandler(SmallEventBigBadPacket)
	async smallEventBigBad(context: PacketContext, packet: SmallEventBigBadPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		let story: string;
		switch (packet.kind) {
			case SmallEventBigBadKind.LIFE_LOSS:
				story = getRandomSmallEventText("smallEvents:bigBad.lifeLoss", lng, packet.sceneries, {
					lifeLoss: formatDamage(packet.lifeLost, packet.extraDamage, lng), ...getGearReplacements(packet.gear)
				});
				break;
			case SmallEventBigBadKind.ALTERATION:
				story = `${getRandomSmallEventText(`smallEvents:bigBad.alterationStories.${packet.receivedStory}`, lng, packet.sceneries, getGearReplacements(packet.gear))} ${CrowniclesIcons.effects[packet.effectId!]}`;
				break;
			case SmallEventBigBadKind.MONEY_LOSS:
				story = getRandomSmallEventText("smallEvents:bigBad.moneyLoss", lng, packet.sceneries, { moneyLost: packet.moneyLost });
				break;
			default:
				story = "";
		}
		const description = withDamageCause(getRandomSmallEventIntro(lng, packet.sceneries) + story, packet.extraDamage, lng);
		await interaction.editReply({ embeds: [new CrowniclesSmallEventEmbed("bigBad", description, interaction.user, lng)] });
	}
}
