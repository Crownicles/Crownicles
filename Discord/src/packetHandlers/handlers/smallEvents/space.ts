import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import { StringUtils } from "../../../utils/StringUtils";
import i18n from "../../../translations/i18n";
import {
	SmallEventSpaceInitialPacket, SmallEventSpaceResultPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventSpacePacket";

export default class SpaceSmallEventHandler {
	@packetHandler(SmallEventSpaceInitialPacket)
	async smallEventSpaceInitial(context: PacketContext, packet: SmallEventSpaceInitialPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		const lng = interaction!.userLanguage;
		await interaction?.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"space",
					i18n.t("smallEvents:space.before_search_format", {
						lng,
						seIntro: getRandomSmallEventIntro(lng, packet.sceneries),
						intro: getRandomSmallEventText("smallEvents:space.intro", lng, packet.sceneries, {
							name: StringUtils.getRandomTranslation("smallEvents:space.names", lng)
						}),
						searchAction: getRandomSmallEventText("smallEvents:space.searchAction", lng, packet.sceneries),
						search: getRandomSmallEventText("smallEvents:space.search", lng, packet.sceneries)
					}),
					interaction.user,
					lng
				)
			]
		});
	}


	@packetHandler(SmallEventSpaceResultPacket)
	async smallEventSpaceResult(context: PacketContext, packet: SmallEventSpaceResultPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const oldMessage = (await interaction.fetchReply()).embeds[0]?.data.description;
		if (!oldMessage) {
			return;
		}
		const lng = interaction.userLanguage;
		const oneOrMoreDays = packet.values.mainValue > 1
			? i18n.t("smallEvents:space.days_other", { lng })
			: i18n.t("smallEvents:space.days_one", { lng });

		await interaction.editReply({
			embeds: [
				new CrowniclesSmallEventEmbed(
					"space",
					i18n.t("smallEvents:space.after_search_format", {
						lng,
						oldMessage: oldMessage.split(" ")
							.slice(1)
							.join(" "),
						actionIntro: getRandomSmallEventText("smallEvents:space.actionIntro", lng, packet.sceneries),
						action: getRandomSmallEventText("smallEvents:space.action", lng, packet.sceneries),
						specific: getRandomSmallEventText(`smallEvents:space.specific.${packet.chosenEvent}`, lng, packet.sceneries, {
							mainValue: packet.chosenEvent === "moonPhase"
								? i18n.tArray("smallEvents:space.moonPhases", {
									lng
								})[packet.values.mainValue]
								: packet.values.mainValue,
							objectWhichWillCrossTheSky: i18n.t("smallEvents:space.nObjectsCrossTheSky", {
								lng,
								count: packet.values.mainValue
							}),
							days: oneOrMoreDays,
							randomObjectName: packet.values.randomObjectName,
							randomObjectDistance: packet.values.randomObjectDistance,
							randomObjectDiameter: packet.values.randomObjectDiameter
						}),
						outro: getRandomSmallEventText("smallEvents:space.outro", lng, packet.sceneries)
					}),
					interaction.user,
					lng
				)
			]
		});
	}
}
