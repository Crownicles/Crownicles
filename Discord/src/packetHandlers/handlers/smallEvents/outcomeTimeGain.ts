import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventOutcomeTimeGainPacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventOutcomeTimeGainPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { SmallEventConstants } from "../../../../../Lib/src/constants/SmallEventConstants";
import i18n from "../../../translations/i18n";

export default class OutcomeTimeGainSmallEventHandler {
	@packetHandler(SmallEventOutcomeTimeGainPacket)
	async smallEventOutcomeTimeGain(context: PacketContext, packet: SmallEventOutcomeTimeGainPacket): Promise<void> {
		const interactionId = context.discord?.interaction;
		const interaction = interactionId ? DiscordCache.getInteraction(interactionId) : null;
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		const description = i18n.t("smallEvents:outcomeTimeGain.story", {
			lng,
			story: i18n.t(`events:${packet.eventId}.possibilities.${packet.possibilityId}.timeGains.${packet.outcomeId}`, { lng }),
			timeDisplay: i18n.formatDuration(packet.amount, lng)
		});
		await interaction.editReply({ embeds: [new CrowniclesSmallEventEmbed(SmallEventConstants.OUTCOME_TIME_GAIN, description, interaction.user, lng)] });
	}
}
