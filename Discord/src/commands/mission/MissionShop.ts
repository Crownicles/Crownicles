import { PacketContext } from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandMissionShopKingsFavor,
	CommandMissionShopMarketAnalysis,
	CommandMissionShopMoney,
	CommandMissionShopPetInformation,
	CommandMissionShopSkipMissionResult,
	MarketTrend
} from "../../../../Lib/src/packets/commands/CommandMissionShopPacket";
import { DiscordCache } from "../../bot/DiscordCache";
import { MessagesUtils } from "../../utils/MessagesUtils";
import { CrowniclesEmbed } from "../../messages/CrowniclesEmbed";
import i18n from "../../translations/i18n";
import { PetUtils } from "../../utils/PetUtils";
import {
	escapeUsername, StringUtils
} from "../../utils/StringUtils";
import { MissionUtils } from "../../utils/MissionUtils";
import {
	baseMoney, withMoneyBlessing
} from "../../utils/MoneyDisplayUtils";
import {
	ReactionCollectorSkipMissionShopItemCloseReaction,
	ReactionCollectorSkipMissionShopItemPacket,
	ReactionCollectorSkipMissionShopItemReaction
} from "../../../../Lib/src/packets/interaction/ReactionCollectorSkipMissionShopItem";
import { DiscordCollectorUtils } from "../../utils/DiscordCollectorUtils";
import { ReactionCollectorReturnTypeOrNull } from "../../packetHandlers/handlers/ReactionCollectorHandlers";
import { Badge } from "../../../../Lib/src/types/Badge";
import {
	asMilliseconds, millisecondsToMinutes
} from "../../../../Lib/src/utils/TimeUtils";
import {
	PetConstants, PetTag
} from "../../../../Lib/src/constants/PetConstants";
import { Language } from "../../../../Lib/src/Language";
import { CrowniclesIcons } from "../../../../Lib/src/CrowniclesIcons";
import { ExpeditionLocationType } from "../../../../Lib/src/constants/ExpeditionConstants";
import {
	PlantConstants, PlantId
} from "../../../../Lib/src/constants/PlantConstants";
import { SendManner } from "../../messages/CrowniclesInteraction";

async function handleBasicMissionShopItem(context: PacketContext, descriptionString: string, descriptionFormat: {
	[keys: string]: string | number;
}, moneyBlessingBonus?: number): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	await interaction.followUp({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:missionsshop.success", {
					lng,
					pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(withMoneyBlessing(i18n.t(descriptionString, {
					lng,
					...descriptionFormat
				}), moneyBlessingBonus, lng))
		]
	});
}

export async function handleMissionShopBadge(context: PacketContext): Promise<void> {
	await handleBasicMissionShopItem(context, "commands:shop.badgeBought", { badgeName: Badge.MISSION_COMPLETER });
}

export async function handleMissionShopMoney(packet: CommandMissionShopMoney, context: PacketContext): Promise<void> {
	await handleBasicMissionShopItem(context, "commands:shop.shopItems.money.giveDescription", {
		amount: baseMoney(packet.amount, packet.moneyBlessingBonus)
	}, packet.moneyBlessingBonus);
}

export async function handleMissionShopKingsFavor(packet: CommandMissionShopKingsFavor, context: PacketContext): Promise<void> {
	await handleBasicMissionShopItem(context, "commands:shop.shopItems.kingsFavor.giveDescription", { thousandPoints: packet.amount });
}

/**
 * Format an expedition location type with its emoji and name
 */
function formatLocationType(type: string, lng: Language): string {
	const emoji = CrowniclesIcons.expedition.locations[type as ExpeditionLocationType] ?? "";
	const name = i18n.t(`models:biomes.${type}`, { lng });
	return `${emoji} ${name}`;
}

/**
 * Build the expedition preferences section for the pet information embed
 */
function buildExpeditionSection(packet: CommandMissionShopPetInformation, lng: Language): string {
	const hasLiked = packet.likedExpeditionTypes && packet.likedExpeditionTypes.length > 0;
	const hasDisliked = packet.dislikedExpeditionTypes && packet.dislikedExpeditionTypes.length > 0;

	if (!hasLiked && !hasDisliked) {
		return i18n.t("commands:shop.shopItems.lovePointsValue.noPreferences", { lng });
	}

	const likedLocations = hasLiked
		? i18n.t("commands:shop.shopItems.lovePointsValue.likedLocations", {
			lng,
			locations: packet.likedExpeditionTypes!.map(type => formatLocationType(type, lng)).join(", ")
		})
		: "";
	const dislikedLocations = hasDisliked
		? i18n.t("commands:shop.shopItems.lovePointsValue.dislikedLocations", {
			lng,
			locations: packet.dislikedExpeditionTypes!.map(type => formatLocationType(type, lng)).join(", ")
		})
		: "";

	return i18n.t("commands:shop.shopItems.lovePointsValue.expeditionPreferences", {
		lng,
		likedLocations,
		dislikedLocations
	});
}

/**
 * Build the line listing the abilities of the pet (flying, keen nose…), empty when it has none
 */
function buildAbilitiesSection(tags: PetTag[], lng: Language): string {
	if (tags.length === 0) {
		return "";
	}
	return i18n.t("commands:shop.shopItems.lovePointsValue.abilities", {
		lng,
		abilities: tags.map(tag => i18n.t(`models:petTags.${tag}`, { lng })).join(", ")
	});
}

type FightEffectComments = {
	commentOnFightEffect: string;
	secondFightEffect: string;
};

/**
 * Build the veterinarian comments on the fight powers of the pet, the second one only exists for some pets
 * @param fightAssistIds
 * @param lng
 */
function buildFightEffectComments(fightAssistIds: string[], lng: Language): FightEffectComments {
	const [firstPowerId, secondPowerId] = fightAssistIds;
	return {
		commentOnFightEffect: StringUtils.getRandomTranslation(`commands:shop.shopItems.lovePointsValue.commentOnFightEffect.${firstPowerId}`, lng),
		secondFightEffect: secondPowerId
			? i18n.t("commands:shop.shopItems.lovePointsValue.secondFightEffect", {
				lng,
				comment: StringUtils.getRandomTranslation(`commands:shop.shopItems.lovePointsValue.commentOnFightEffect.${secondPowerId}`, lng)
			})
			: ""
	};
}

export async function handleLovePointsValueShopItem(packet: CommandMissionShopPetInformation, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;

	const expeditionSection = buildExpeditionSection(packet, lng);

	const description = i18n.t("commands:shop.shopItems.lovePointsValue.giveDesc", {
		lng,
		petName: PetUtils.petToShortString(lng, packet.nickname, packet.typeId, packet.sex),
		commentOnPetAge: i18n.t("commands:shop.shopItems.lovePointsValue.ageComment", {
			lng,
			context: packet.ageCategory,
			age: packet.petId - 1
		}),
		actualLP: packet.lovePoints,
		maxLovePoints: PetConstants.MAX_LOVE_POINTS,
		diet: PetUtils.getDietDisplay(packet.diet, lng),
		force: packet.force,
		speed: packet.speed,
		feedDelay: i18n.formatDuration(millisecondsToMinutes(asMilliseconds(packet.feedDelay)), lng),
		nextFeed: PetUtils.getFeedCooldownDisplay(packet.nextFeed, lng),
		abilitiesSection: buildAbilitiesSection(packet.tags, lng),
		...buildFightEffectComments(packet.fightAssistIds, lng),
		commentOnResult: StringUtils.getRandomTranslation(`commands:shop.shopItems.lovePointsValue.advice.${packet.loveLevel}`, lng),
		expeditionSection,
		dwarfPet: packet.randomPetDwarf
			? StringUtils.getRandomTranslation("commands:shop.shopItems.lovePointsValue.dwarf", lng, {
				pet: PetUtils.petToShortString(lng, undefined, packet.randomPetDwarf.typeId, packet.randomPetDwarf.sex),
				numberOfPetsNotSeen: packet.randomPetDwarf.numberOfPetsNotSeen
			})
			: ""
	}) + (packet.lovePointsGained
		? i18n.t("commands:shop.shopItems.lovePointsValue.lovePointsGained", {
			lng,
			amount: packet.lovePointsGained
		})
		: "");

	await interaction.followUp({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:shop.shopItems.lovePointsValue.giveTitle", {
					lng,
					pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(description)
		]
	});
}

export async function skipMissionShopItemCollector(context: PacketContext, packet: ReactionCollectorSkipMissionShopItemPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;
	const embed = new CrowniclesEmbed()
		.formatAuthor(i18n.t("commands:shop.shopItems.skipMission.giveTitle", {
			lng,
			pseudo: escapeUsername(interaction.user.displayName)
		}), interaction.user)
		.setDescription(`${i18n.t("commands:shop.shopItems.skipMission.giveDesc", {
			lng
		})}\n\n`);
	const reactions: ReactionCollectorSkipMissionShopItemReaction[] = packet.reactions
		.map(reaction => reaction.data as ReactionCollectorSkipMissionShopItemReaction)
		.filter(reaction => reaction.mission);
	return await DiscordCollectorUtils.createChoiceListCollector(interaction, {
		packet,
		context
	}, {
		embed,
		items: reactions.map(reaction => MissionUtils.formatBaseMission(reaction.mission, lng))
	}, {
		refuse: {
			can: true,
			reactionIndex: packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorSkipMissionShopItemCloseReaction.name)
		},
		sendManner: SendManner.FOLLOWUP
	});
}

export async function skipMissionShopResult(packet: CommandMissionShopSkipMissionResult, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	await MessagesUtils.editClickReply(context, {
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:shop.shopItems.skipMission.successTitle", {
					lng,
					pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(`${i18n.t("commands:shop.shopItems.skipMission.successDescription", {
					lng,
					mission: MissionUtils.formatBaseMission(packet.oldMission, lng)
				})}\n${i18n.t("commands:shop.shopItems.skipMission.getNewMission", {
					lng,
					mission: MissionUtils.formatBaseMission(packet.newMission, lng)
				})}`)
		]
	});
}


const TREND_KEYS: Record<MarketTrend, string> = {
	[MarketTrend.NON_APPLICABLE]: "stable",
	[MarketTrend.BIG_DROP]: "bigDrop",
	[MarketTrend.DROP]: "drop",
	[MarketTrend.STABLE]: "stable",
	[MarketTrend.RISE]: "rise",
	[MarketTrend.BIG_RISE]: "bigRise"
} as const;

type TrendKey = typeof TREND_KEYS[keyof typeof TREND_KEYS];

/**
 * Get the translation key suffix for a given market trend
 */
function getTrendKey(trend: MarketTrend): TrendKey {
	return TREND_KEYS[trend] ?? "stable";
}

const TIME_HORIZONS = [
	"tomorrow",
	"threeDays",
	"oneWeek"
] as const;

/**
 * Format trend forecasts for a plant
 */
function formatPlantTrends(params: {
	plantId: PlantId;
	trends: MarketTrend[];
	translationPrefix: string;
	lng: Language;
	breakOnNonApplicable: boolean;
}): string {
	let text = `\n\n${i18n.t("commands:shop.shopItems.marketAnalysis.plantHeader", {
		lng: params.lng, plantId: params.plantId, context: "bold"
	})}`;
	for (let i = 0; i < TIME_HORIZONS.length; i++) {
		if (params.trends[i] === MarketTrend.NON_APPLICABLE) {
			if (params.breakOnNonApplicable) {
				break;
			}
			continue;
		}
		const horizon = TIME_HORIZONS[i];
		const trendKey = getTrendKey(params.trends[i]);
		text += `\n${i18n.t(`commands:shop.shopItems.marketAnalysis.${params.translationPrefix}.${horizon}.${trendKey}`, {
			lng: params.lng, plantId: params.plantId
		})}`;
	}
	return text;
}

/**
 * Build the plant rotation notice and new plant forecasts
 */
function buildRotationSection(packet: CommandMissionShopMarketAnalysis, lng: Language): string {
	if (!packet.plantRotation) {
		return "";
	}

	const horizonLabel = i18n.t("commands:shop.shopItems.marketAnalysis.rotationHorizon", {
		lng, count: packet.plantRotation.daysUntilRotation
	});
	const newPlantsList = packet.plantRotation.newPlantIds.map(plantId =>
		i18n.t("commands:shop.shopItems.marketAnalysis.plantHeader", {
			lng, plantId
		})).join(", ");

	let text = `\n\n${i18n.t("commands:shop.shopItems.marketAnalysis.rotation", {
		lng,
		horizon: horizonLabel,
		newPlants: newPlantsList
	})}`;

	// Show forecasts for each new plant at post-rotation horizons
	for (const forecast of packet.plantRotation.newPlantForecasts) {
		text += formatPlantTrends({
			plantId: forecast.plantId, trends: forecast.trends, translationPrefix: "newPlants", lng, breakOnNonApplicable: false
		});
	}

	return text;
}

/**
 * Build the market analysis text from the packet data
 */
function buildMarketAnalysisText(packet: CommandMissionShopMarketAnalysis, lng: Language): string {
	// Intro
	let text = i18n.t("commands:shop.shopItems.marketAnalysis.intro", { lng });

	// King's money section
	text += `\n\n${i18n.t("commands:shop.shopItems.marketAnalysis.kingsMoneyTitle", { lng })}`;
	for (let i = 0; i < TIME_HORIZONS.length; i++) {
		const horizon = TIME_HORIZONS[i];
		const trendKey = getTrendKey(packet.kingsMoneyTrends[i]);
		text += `\n${i18n.t(`commands:shop.shopItems.marketAnalysis.kingsMoney.${horizon}.${trendKey}`, { lng })}`;
	}

	// Plants section
	text += `\n\n${i18n.t("commands:shop.shopItems.marketAnalysis.plantsTitle", { lng })}`;
	for (const plantTrend of packet.plantTrends) {
		const plant = PlantConstants.getPlantById(plantTrend.plantId);
		if (!plant) {
			continue;
		}

		/*
		 * Skip plants whose trends are entirely NON_APPLICABLE (typically
		 * happens when the rotation lands on the very next day — every
		 * forecast horizon is past the rotation). Without this filter the
		 * header would render with no body, leaving a confusing empty
		 * "Trèfle doré :" line (#4255).
		 */
		if (plantTrend.trends.every(trend => trend === MarketTrend.NON_APPLICABLE)) {
			continue;
		}

		text += formatPlantTrends({
			plantId: plantTrend.plantId, trends: plantTrend.trends, translationPrefix: "plants", lng, breakOnNonApplicable: true
		});
	}

	// Rotation notice and new plant forecasts if applicable
	text += buildRotationSection(packet, lng);

	// Outro
	text += `\n\n${i18n.t("commands:shop.shopItems.marketAnalysis.outro", { lng })}`;

	return text;
}

export async function handleMarketAnalysis(packet: CommandMissionShopMarketAnalysis, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction!);
	if (!interaction) {
		return;
	}
	const lng = interaction.userLanguage;
	await interaction.followUp({
		embeds: [
			new CrowniclesEmbed()
				.formatAuthor(i18n.t("commands:shop.shopItems.marketAnalysis.giveTitle", {
					lng,
					pseudo: escapeUsername(interaction.user.displayName)
				}), interaction.user)
				.setDescription(buildMarketAnalysisText(packet, lng))
		]
	});
}
