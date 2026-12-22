import { ReactionCollectorLimogesPacket } from "../../../Lib/src/packets/interaction/ReactionCollectorLimoges";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { MessagesUtils } from "../utils/MessagesUtils";
import i18n from "../translations/i18n";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../utils/SmallEventUtils";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { StringUtils } from "../utils/StringUtils";
import {
	formatDamage, withDamageCause
} from "../utils/AlterationDisplayUtils";
import { SmallEventLimogesPacket } from "../../../Lib/src/packets/smallEvents/SmallEventLimogesPacket";
import { getChoiceLabel } from "../utils/MaskedChoicesUtils";

export async function limogesCollector(context: PacketContext, packet: ReactionCollectorLimogesPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return null;
	}
	const data = packet.data.data;
	const lng = interaction.userLanguage;

	const intro = getRandomSmallEventIntro(lng, packet.sceneries);
	const story = getRandomSmallEventText("smallEvents:limoges.stories", lng, packet.sceneries);
	const question = getChoiceLabel(i18n.t(`smallEvents:limoges.questions.${data.questionId}`, { lng }), data.choicesMasked, lng, "smallEvents:limoges.maskedQuestions");
	const description = `${intro}${story}\n\n${question}`;

	const embed = new CrowniclesSmallEventEmbed(
		"limoges",
		description,
		interaction.user,
		lng
	);

	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context);
}

export async function limogesResult(packet: SmallEventLimogesPacket, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}

	const lng = context.discord!.language;

	let outcome: string;
	if (packet.isSuccess) {
		if (!packet.reward) {
			throw new Error("Missing reward for successful Limoges small event outcome");
		}
		outcome = getRandomSmallEventText("smallEvents:limoges.successStories", lng, packet.sceneries, {
			experience: packet.reward.experience,
			score: packet.reward.score
		});
	}
	else if (!packet.penalty) {
		outcome = getRandomSmallEventText("smallEvents:limoges.failureFallback", lng, packet.sceneries);
	}
	else {
		const amount = formatDamage(packet.penalty.amount, packet.extraDamage, lng);
		const amountDisplay = packet.penalty.type === "time" ? i18n.formatDuration(packet.penalty.amount, lng) : amount;
		outcome = i18n.t(`smallEvents:limoges.penalties.${packet.penalty.type}`, {
			lng,
			amount,
			amountDisplay
		});
	}

	const recapKey = `smallEvents:limoges.recap.${packet.isSuccess ? "success" : "failure"}.${packet.shouldHaveAccepted ? "accept" : "refuse"}`;
	const description = StringUtils.joinParagraphs([i18n.t(recapKey, { lng }), withDamageCause(outcome, packet.extraDamage, lng)]);

	await MessagesUtils.editClickReply(context, {
		embeds: [
			new CrowniclesSmallEventEmbed(
				"limoges",
				description,
				MessagesUtils.getClickUser(context) ?? interaction.user,
				lng
			)
		]
	});
}
