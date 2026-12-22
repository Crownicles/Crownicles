import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { MessagesUtils } from "../../../utils/MessagesUtils";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { withKarmaTrend } from "../../../utils/KarmaDisplayUtils";
import {
	InteractOtherPlayerInteraction, SmallEventInteractOtherPlayersAcceptToGivePoorPacket, SmallEventInteractOtherPlayersPacket, SmallEventInteractOtherPlayersRefuseToGivePoorPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventInteractOtherPlayers";
import {
	handleEffectInteraction, handleNoPlayerInteraction, handleOtherInteractions, interactOtherPlayerGetPlayerDisplay
} from "../../../smallEvents/interactOtherPlayers";
import { getRandomSmallEventText } from "../../../utils/SmallEventUtils";

export default class InteractOtherPlayersSmallEventHandler {
	@packetHandler(SmallEventInteractOtherPlayersPacket)
	async smallEventInteractOtherPlayers(context: PacketContext, packet: SmallEventInteractOtherPlayersPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = interaction.userLanguage;

		if (!packet.keycloakId) {
			await handleNoPlayerInteraction(interaction, packet, lng);
			return;
		}

		if (!packet.data) {
			throw new Error("No packet data defined in InteractOtherPlayers small event");
		}

		const playerDisplay = await interactOtherPlayerGetPlayerDisplay(packet.keycloakId, packet.data.rank, lng);

		if (packet.playerInteraction === InteractOtherPlayerInteraction.EFFECT) {
			await handleEffectInteraction(interaction, packet, lng, playerDisplay);
			return;
		}

		await handleOtherInteractions(interaction, packet, lng, playerDisplay);
	}


	@packetHandler(SmallEventInteractOtherPlayersAcceptToGivePoorPacket)
	async smallEventInteractOtherPlayersAcceptToGivePoor(context: PacketContext, packet: SmallEventInteractOtherPlayersAcceptToGivePoorPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = context.discord!.language;
		await MessagesUtils.editClickReply(context, {
			embeds: [
				new CrowniclesSmallEventEmbed(
					"interactOtherPlayers",
					withKarmaTrend(getRandomSmallEventText("smallEvents:interactOtherPlayers.poor_give_money", lng, packet.sceneries), packet.karma, lng),
					MessagesUtils.getClickUser(context) ?? interaction.user,
					lng
				)
			]
		});
	}


	@packetHandler(SmallEventInteractOtherPlayersRefuseToGivePoorPacket)
	async smallEventInteractOtherPlayersRefuseToGivePoor(context: PacketContext, packet: SmallEventInteractOtherPlayersRefuseToGivePoorPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = context.discord!.language;
		await MessagesUtils.editClickOrCommandReply(context, {
			embeds: [
				new CrowniclesSmallEventEmbed(
					"interactOtherPlayers",
					getRandomSmallEventText("smallEvents:interactOtherPlayers.poor_dont_give_money", lng, packet.sceneries),
					MessagesUtils.getClickUser(context) ?? interaction.user,
					lng
				)
			]
		});
	}
}
