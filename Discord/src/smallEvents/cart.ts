import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { MessagesUtils } from "../utils/MessagesUtils";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import { SmallEventCartPacket } from "../../../Lib/src/packets/smallEvents/SmallEventCartPacket";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import i18n from "../translations/i18n";
import {
	getRandomSmallEventIntro, getRandomSmallEventText
} from "../utils/SmallEventUtils";
import { StringUtils } from "../utils/StringUtils";
import {
	DisplayedDestination, ReactionCollectorCartPacket
} from "../../../Lib/src/packets/interaction/ReactionCollectorCart";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { Language } from "../../../Lib/src/Language";

type CartOfferStory = "knownDestination" | "unknownDestination" | "destinationHiddenByAffection";

/**
 * How the cart driver offers the trip: the affection of the player can keep them from knowing the destination he names
 */
function getCartOfferStory(destination: DisplayedDestination): CartOfferStory {
	if (destination.hiddenByAffection) {
		return "destinationHiddenByAffection";
	}
	return destination.isDisplayed ? "knownDestination" : "unknownDestination";
}

/**
 * The destination as the cart driver names it, when the player can know it
 */
function getDestinationDisplay(destination: DisplayedDestination, lng: Language): string {
	if (!destination.isDisplayed || !destination.type) {
		return "";
	}
	return `${CrowniclesIcons.mapTypes[destination.type]} ${i18n.t(`models:map_locations.${destination.id}.name`, { lng })}`;
}

export async function cartCollector(context: PacketContext, packet: ReactionCollectorCartPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction)!;
	const data = packet.data.data;
	const lng = interaction!.userLanguage;

	const embed = new CrowniclesSmallEventEmbed(
		"cart",
		getRandomSmallEventIntro(lng, packet.sceneries)
		+ getRandomSmallEventText(`smallEvents:cart.${getCartOfferStory(data.displayedDestination)}`, lng, packet.sceneries, {
			price: data.price,
			moneyEmote: CrowniclesIcons.unitValues.money,
			destination: getDestinationDisplay(data.displayedDestination, lng)
		})
		+ StringUtils.getRandomTranslation("smallEvents:cart.menu", lng),
		interaction.user,
		lng
	);

	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context, {
		emojis: {
			accept: CrowniclesIcons.cartSmallEvent.accept,
			refuse: CrowniclesIcons.cartSmallEvent.refuse
		}
	});
}

type CartStory = "notEnoughMoney" | "travelRefused" | "scamTravelDone" | "normalTravelDone" | "unknownDestinationTravelDone";

const CART_NO_SCORE_STORIES: CartStory[] = ["notEnoughMoney", "travelRefused"];

function getCartStory(packet: SmallEventCartPacket): CartStory {
	if (!packet.travelDone.hasEnoughMoney && packet.travelDone.isAccepted) {
		return "notEnoughMoney";
	}
	if (!packet.travelDone.isAccepted) {
		return "travelRefused";
	}
	return packet.isScam ? "scamTravelDone" : packet.isDisplayed ? "normalTravelDone" : "unknownDestinationTravelDone";
}

function getGainScoreText(story: CartStory, packet: SmallEventCartPacket, lng: Language): string {
	if (CART_NO_SCORE_STORIES.includes(story) || packet.pointsWon <= 0) {
		return "";
	}
	return i18n.t("smallEvents:cart.confirmedScore", {
		lng,
		score: packet.pointsWon
	});
}

export async function cartResult(packet: SmallEventCartPacket, context: PacketContext): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const lng = context.discord!.language;
	const story = getCartStory(packet);
	const gainScoreText = getGainScoreText(story, packet, lng);

	// Without any click, the collector ended by itself: the result replaces the event
	await MessagesUtils.editClickOrCommandReply(context, {
		embeds: [
			new CrowniclesSmallEventEmbed(
				"cart",
				getRandomSmallEventText(`smallEvents:cart.${story}`, lng, packet.sceneries) + gainScoreText,
				interaction.user,
				lng
			)
		]
	});
}
