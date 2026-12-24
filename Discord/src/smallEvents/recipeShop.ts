import { StringUtils } from "../utils/StringUtils";
import {
	ReactionCollectorRecipeShopSmallEventPacket,
	RecipeShopSource
} from "../../../Lib/src/packets/interaction/ReactionCollectorRecipeShopSmallEvent";
import { PacketContext } from "../../../Lib/src/packets/CrowniclesPacket";
import { DiscordCache } from "../bot/DiscordCache";
import { MessagesUtils } from "../utils/MessagesUtils";
import { CrowniclesSmallEventEmbed } from "../messages/CrowniclesSmallEventEmbed";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import { RecipeDisplayInfo } from "../../../Lib/src/types/CookingTypes";
import { ReactionCollectorReturnTypeOrNull } from "../packetHandlers/handlers/ReactionCollectorHandlers";
import { DiscordCollectorUtils } from "../utils/DiscordCollectorUtils";
import {
	buildRecipeDiscoveryMessage, formatRecipe
} from "../utils/CookingDisplayUtils";
import { buildFarmerDescription } from "../packetHandlers/handlers/smallEvents/farmer";
import { buildUltimateFoodMerchantDescription } from "../packetHandlers/handlers/smallEvents/ultimateFoodMerchant";

/**
 * Maps each recipe shop source to the small event icon used for its embeds
 */
const RECIPE_SHOP_SOURCE_ICON: Record<RecipeShopSource, keyof typeof CrowniclesIcons.smallEvents> = {
	[RecipeShopSource.FARMER]: "farmer",
	[RecipeShopSource.GASPARD_JO]: "ultimateFoodMerchant"
};

/**
 * Build the base event description (without the recipe offer) for a recipe shop offer
 */
function buildBaseDescription(packet: ReactionCollectorRecipeShopSmallEventPacket, lng: Language): string {
	const data = packet.data.data;
	if (data.source === RecipeShopSource.FARMER && data.farmer) {
		return buildFarmerDescription({
			...data.farmer, sceneries: packet.sceneries
		}, lng);
	}
	if (data.source === RecipeShopSource.GASPARD_JO && data.ultimateFoodMerchant) {
		return buildUltimateFoodMerchantDescription({
			...data.ultimateFoodMerchant, sceneries: packet.sceneries
		}, lng);
	}
	return "";
}

/**
 * Build the full description shown on the recipe purchase offer (base outcome + offer line)
 */
function buildOfferDescription(packet: ReactionCollectorRecipeShopSmallEventPacket, lng: Language): string {
	const data = packet.data.data;
	const offerLine = i18n.t(`smallEvents:recipeShop.offer.${data.source}`, {
		lng,
		recipe: formatRecipe(data.recipe, lng),
		price: data.recipeCost
	});
	return StringUtils.joinParagraphs([buildBaseDescription(packet, lng), offerLine]);
}

/**
 * Display the recipe purchase offer collector
 */
export async function recipeShopCollector(context: PacketContext, packet: ReactionCollectorRecipeShopSmallEventPacket): Promise<ReactionCollectorReturnTypeOrNull> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return null;
	}
	const lng = interaction.userLanguage;
	const data = packet.data.data;

	const embed = new CrowniclesSmallEventEmbed(
		RECIPE_SHOP_SOURCE_ICON[data.source],
		buildOfferDescription(packet, lng),
		interaction.user,
		lng
	);
	return await DiscordCollectorUtils.createAcceptRefuseCollector(interaction, embed, packet, context);
}

/**
 * Edit the offer message to show the outcome of the recipe purchase decision
 */
export async function recipeShopOutcomeHandler(context: PacketContext, source: RecipeShopSource, description: string): Promise<void> {
	const interaction = DiscordCache.getInteraction(context.discord!.interaction);
	if (!interaction) {
		return;
	}
	const lng = context.discord!.language;
	await MessagesUtils.editClickReply(context, {
		embeds: [
			new CrowniclesSmallEventEmbed(
				RECIPE_SHOP_SOURCE_ICON[source],
				description,
				MessagesUtils.getClickUser(context) ?? interaction.user,
				lng
			)
		],
		components: []
	});
}

/**
 * Build the "recipe purchased" outcome message
 */
export function buildRecipePurchasedMessage(recipe: RecipeDisplayInfo, recipeCost: number, lng: Language): string {
	return buildRecipeDiscoveryMessage([recipe], lng, recipeCost);
}
