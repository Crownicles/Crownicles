import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../../../utils/StringUtils";
import {
	baseMoney, withMoneyBlessing
} from "../../../utils/MoneyDisplayUtils";
import i18n from "../../../translations/i18n";
import { PetUtils } from "../../../utils/PetUtils";
import { SmallEventDwarfPetFanPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventDwarfPetFanPacket";

export default class DwarfPetFanSmallEventHandler {
	@packetHandler(SmallEventDwarfPetFanPacket)
	async smallEventDwarfPetFan(context: PacketContext, packet: SmallEventDwarfPetFanPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		const keyReward = packet.isGemReward ? "gem" : "money";
		const reward = packet.amount !== undefined
			? i18n.t(`smallEvents:dwarfPetFan.reward.${keyReward}`, {
				lng, amount: baseMoney(packet.amount, packet.moneyBlessingBonus)
			})
			: "";
		const intro = StringUtils.getRandomTranslation("smallEvents:dwarfPetFan.intro", lng);
		const story = StringUtils.getRandomTranslation(`smallEvents:dwarfPetFan.${packet.interactionName}`, lng, {
			...packet.petTypeId !== undefined && packet.petSex
				? {
					context: packet.petSex,
					pet: PetUtils.petToShortString(lng, packet.petNickname, packet.petTypeId, packet.petSex)
				}
				: { pet: "" },
			reward
		});
		await interaction.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"dwarfPetFan",
					withMoneyBlessing(`${intro} ${story}`, packet.moneyBlessingBonus, lng),
					interaction.user,
					lng
				)
			]
		});
	}
}
