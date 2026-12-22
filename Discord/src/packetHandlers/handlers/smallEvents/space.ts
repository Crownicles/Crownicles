import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../../../utils/StringUtils";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import i18n from "../../../translations/i18n";
import { SmallEventSpacePacket } from "../../../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";
import { CrowniclesIcons } from "../../../../../Lib/src/CrowniclesIcons";
import { Language } from "../../../../../Lib/src/Language";
import { SkyDisplayUtils } from "../../../utils/SkyDisplayUtils";
import { DiscordConstants } from "../../../DiscordConstants";
import { SKY_EVENT_TYPES } from "../../../../../Lib/src/constants/SkyConstants";

function buildDayObjectLine(packet: SmallEventSpacePacket, lng: Language): string {
	if (!packet.dayObject) {
		return getRandomSmallEventText("smallEvents:space.cloudy", lng, packet.sceneries);
	}
	const line = getRandomSmallEventText("smallEvents:space.dayObject", lng, packet.sceneries, SkyDisplayUtils.getAsteroidParams(packet.dayObject, lng));
	return packet.dayObject.hazardous ? line + i18n.t("smallEvents:space.hazardous", { lng }) : line;
}

function buildAgenda(packet: SmallEventSpacePacket, lng: Language): string {
	if (packet.agenda.length === 0) {
		return i18n.t("smallEvents:space.agendaEmpty", { lng });
	}
	return StringUtils.joinLines([
		i18n.t("smallEvents:space.agendaTitle", { lng }),
		...packet.agenda.map(event => SkyDisplayUtils.formatAgendaEntry(event, lng))
	]);
}

/**
 * What the astronomer tells once they watched the sky, a fallen fireball first
 */
function buildFindings(packet: SmallEventSpacePacket, lng: Language): string {
	return StringUtils.joinParagraphs([
		packet.telescopeGiven && i18n.t("smallEvents:space.telescopeGift", { lng }),
		packet.questReward && SkyDisplayUtils.formatQuestReward(packet.questReward, lng),
		packet.fireball?.details.type === SKY_EVENT_TYPES.FIREBALL && i18n.t("smallEvents:space.fireball", {
			lng, ...SkyDisplayUtils.getRoadParams(packet.fireball.details, lng)
		}),
		buildDayObjectLine(packet, lng),
		buildAgenda(packet, lng),
		getRandomSmallEventText("smallEvents:space.outro", lng, packet.sceneries)
	]);
}

export default class SpaceSmallEventHandler {
	@packetHandler(SmallEventSpacePacket)
	async smallEventSpace(context: PacketContext, packet: SmallEventSpacePacket): Promise<void> {
		const interaction = context.discord && DiscordCache.getInteraction(context.discord.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;
		const meeting = getRandomSmallEventIntro(lng, packet.sceneries) + getRandomSmallEventText("smallEvents:space.intro", lng, packet.sceneries);
		const search = `${CrowniclesIcons.other.telescope} *${getRandomSmallEventText("smallEvents:space.search", lng, packet.sceneries)}*`;
		const buildEmbed = (description: string): CrowniclesSmallEventEmbed =>
			new CrowniclesSmallEventEmbed("space", description, interaction.user, lng);

		await interaction.editReply({ embeds: [buildEmbed(StringUtils.joinParagraphs([meeting, search]))] });

		// The astronomer takes their time to watch the sky before telling what they see
		const findings = buildFindings(packet, lng);
		setTimeout(() => {
			interaction.editReply({ embeds: [buildEmbed(StringUtils.joinParagraphs([meeting, findings]))] })
				.catch(() => null);
		}, DiscordConstants.ASTRONOMER_SEARCH_DELAY_MS);
	}
}
