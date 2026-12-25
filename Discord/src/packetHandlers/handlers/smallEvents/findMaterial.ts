import { StringUtils } from "../../../utils/StringUtils";
import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import i18n from "../../../translations/i18n";
import { CrowniclesIcons } from "../../../../../Lib/src/CrowniclesIcons";
import { MATERIAL_ITEM_RARITIES } from "../../../../../Lib/src/constants/ItemConstants";
import { SmallEventFindMaterialPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventFindMaterialPacket";

export default class FindMaterialSmallEventHandler {
	@packetHandler(SmallEventFindMaterialPacket)
	async smallEventFindMaterial(context: PacketContext, packet: SmallEventFindMaterialPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;

		const typeStory = getRandomSmallEventText(`smallEvents:findMaterial.typesStories.${packet.materialType}`, lng, packet.sceneries);
		const foundStory = i18n.t(`smallEvents:findMaterial.foundStories.${packet.materialRarity}`, {
			lng,
			materialId: packet.materialId,
			materialEmote: CrowniclesIcons.materials[packet.materialId],
			rarityEmote: CrowniclesIcons.rarity[MATERIAL_ITEM_RARITIES[packet.materialRarity]],
			quantity: packet.quantity
		});

		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"findMaterial",
					StringUtils.joinParagraphs([`${getRandomSmallEventIntro(lng, packet.sceneries)}${typeStory}`, foundStory]),
					interaction.user,
					lng
				)
			]
		});
	}
}
