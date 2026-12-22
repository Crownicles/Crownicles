import { packetHandler } from "../../PacketHandler";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { MessagesUtils } from "../../../utils/MessagesUtils";
import { CrowniclesSmallEventEmbed } from "../../../messages/CrowniclesSmallEventEmbed";
import { StringUtils } from "../../../utils/StringUtils";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../../../utils/SmallEventUtils";
import {
	GardenerConsolation, getGardenerStoryVariant, SmallEventGardenerPacket
} from "../../../../../Lib/src/packets/smallEvents/SmallEventGardenerPacket";
import {
	GARDENER_INTERACTIONS, PlantConstants, SEED_CONDITION_FAILURE
} from "../../../../../Lib/src/constants/PlantConstants";
import { Language } from "../../../../../Lib/src/Language";
import i18n from "../../../translations/i18n";

function buildAdviceReplacements(packet: SmallEventGardenerPacket): Record<string, unknown> {
	if (packet.plantId <= 0) {
		return {};
	}
	if (packet.conditionKey === SEED_CONDITION_FAILURE.NEED_LEVEL) {
		return { level: PlantConstants.SEED_LEVEL_REQUIREMENTS[packet.plantId as keyof typeof PlantConstants.SEED_LEVEL_REQUIREMENTS] };
	}
	if (packet.conditionKey === SEED_CONDITION_FAILURE.NEED_MONEY) {
		return { cost: PlantConstants.SEED_COSTS[packet.plantId as keyof typeof PlantConstants.SEED_COSTS] };
	}
	if (packet.conditionKey === SEED_CONDITION_FAILURE.NEED_MOONLIGHT || packet.conditionKey === SEED_CONDITION_FAILURE.NEED_NIGHT) {
		return { innNightHours: PlantConstants.INN_NIGHT_FAVOR_HOURS };
	}
	return {};
}

/**
 * Text of the gift the gardener gives when he cannot hand over the next seed
 */
function buildConsolationText(consolation: GardenerConsolation, lng: Language): string {
	if ("materialId" in consolation) {
		return StringUtils.getRandomTranslation("smallEvents:gardener.rewards.consolation.material", lng, {
			materialId: consolation.materialId
		});
	}
	return StringUtils.joinParagraphs([
		StringUtils.getRandomTranslation("smallEvents:gardener.rewards.consolation.plant", lng, {
			plantId: consolation.plantId
		}),
		consolation.sentToHomeStorage && i18n.t("smallEvents:gardener.rewards.plantSentToHomeStorage", { lng })
	]);
}

function buildGardenerRewardText(packet: SmallEventGardenerPacket, lng: Language): string {
	switch (packet.interactionName) {
		case GARDENER_INTERACTIONS.SEED:
			return StringUtils.getRandomTranslation(`smallEvents:gardener.rewards.seed.${packet.conditionKey}`, lng, {
				cost: packet.cost
			});
		case GARDENER_INTERACTIONS.ADVICE:
			return StringUtils.joinParagraphs([
				getRandomSmallEventText(
					`smallEvents:gardener.rewards.advice.${packet.conditionKey}`,
					lng,
					packet.sceneries,
					buildAdviceReplacements(packet)
				),
				packet.consolation && buildConsolationText(packet.consolation, lng)
			]);
		case GARDENER_INTERACTIONS.PLANT:
			return StringUtils.joinParagraphs([
				StringUtils.getRandomTranslation("smallEvents:gardener.rewards.plant", lng, {
					plantId: packet.plantId
				}),
				packet.sentToHomeStorage && i18n.t("smallEvents:gardener.rewards.plantSentToHomeStorage", { lng })
			]);
		case GARDENER_INTERACTIONS.MATERIAL:
			return StringUtils.getRandomTranslation("smallEvents:gardener.rewards.material", lng, {
				materialId: packet.materialId
			});
		default:
			return "";
	}
}

export default class GardenerSmallEventHandler {
	@packetHandler(SmallEventGardenerPacket)
	async smallEventGardener(context: PacketContext, packet: SmallEventGardenerPacket): Promise<void> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			return;
		}
		const lng = context.discord!.language;

		const isFromCollector = Boolean(context.discord!.buttonInteraction);
		const storyVariant = getGardenerStoryVariant(packet.isFirstEncounter);
		const story = isFromCollector
			? ""
			: getRandomSmallEventIntro(lng, packet.sceneries) + getRandomSmallEventText(`smallEvents:gardener.stories.${storyVariant}`, lng, packet.sceneries);

		const rewardText = buildGardenerRewardText(packet, lng);

		await MessagesUtils.editClickOrCommandReply(context, {
			embeds: [
				new CrowniclesSmallEventEmbed(
					"gardener",
					story + rewardText,
					MessagesUtils.getClickUser(context) ?? interaction.user,
					lng
				)
			]
		});
	}
}
