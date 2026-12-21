import {
	CrowniclesNestedMenu,
	CrowniclesNestedMenuCollector,
	CrowniclesNestedMenus,
	MenuSendError
} from "../../../messages/CrowniclesNestedMenus";
import i18n from "../../../translations/i18n";
import { DisplayUtils } from "../../../utils/DisplayUtils";
import { CrowniclesInteraction } from "../../../messages/CrowniclesInteraction";
import {
	makePacket, PacketContext
} from "../../../../../Lib/src/packets/CrowniclesPacket";
import { ReactionCollectorCityData } from "../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	ButtonBuilder, ButtonStyle, ContainerBuilder, Message,
	MessageComponentInteraction, SectionBuilder,
	TextDisplayBuilder
} from "discord.js";
import { CrowniclesIcons } from "../../../../../Lib/src/CrowniclesIcons";
import { CITY_SERVICES } from "../../../../../Lib/src/constants/CityServiceConstants";
import {
	ReactionCollectorCreationPacket,
	ReactionCollectorRefuseReaction
} from "../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { DiscordCache } from "../../../bot/DiscordCache";
import { sendInteractionNotForYou } from "../../../utils/ErrorUtils";
import { DiscordCollectorUtils } from "../../../utils/DiscordCollectorUtils";
import { ReactionCollectorReturnTypeOrNull } from "../../../packetHandlers/handlers/ReactionCollectorHandlers";
import { PacketUtils } from "../../../utils/PacketUtils";
import { ReactionCollectorResetTimerPacketReq } from "../../../../../Lib/src/packets/interaction/ReactionCollectorResetTimer";
import { Language } from "../../../../../Lib/src/Language";
import {
	getHomeMenu, getHomeSubMenus, HomeMenuIds
} from "./home";
import { HomeMenuParams } from "./home/HomeMenuTypes";
import { getBlacksmithMenus } from "./blacksmith/BlacksmithMenu";
import { getScrapDealerMenus } from "./scrapDealer/ScrapDealerMenu";
import { getRoyalBlacksmithMenus } from "./royalBlacksmith/RoyalBlacksmithMenu";
import {
	ReportCityButtonStyles, ReportCityMenuIds
} from "./ReportCityMenuConstants";
import {
	getGuildDomainMenu, getGuildDomainSubMenus
} from "./guildDomain/GuildDomainMenu";
import { getGuildFoodShopMenu } from "./guildFoodShop/GuildFoodShopMenu";
import { getMainMenu } from "./cityMenu/MainMenu";
import { getInnMenu } from "./cityMenu/InnMenu";
import {
	getEnchanterDisenchantMenu, getEnchanterMenu
} from "./cityMenu/EnchanterMenu";
import { getManageHomeMenu } from "./cityMenu/NotaryMenu";
import { getHealMenu } from "./cityMenu/HealMenu";
import { getBossArchivistMenus } from "./cityMenu/BossArchivistMenu";
import { registerCityMessageOwner } from "./CityMessageHandoff";

type CityCollectorHandler = (
	customId: string,
	buttonInteraction: MessageComponentInteraction,
	nestedMenus: CrowniclesNestedMenus
) => Promise<void>;

/**
 * Creates a standard collector factory for city sub-menus.
 * Handles user ID validation and routes button interactions to the provided handler.
 */
export function createCityCollector(
	interaction: CrowniclesInteraction,
	collectorTime: number,
	handler: CityCollectorHandler
): (nestedMenus: CrowniclesNestedMenus, message: Message) => CrowniclesNestedMenuCollector {
	const lng = interaction.userLanguage;

	return (nestedMenus, message) => {
		const collector = message.createMessageComponentCollector({ time: collectorTime });

		collector.on("collect", async (buttonInteraction: MessageComponentInteraction) => {
			if (buttonInteraction.user.id !== interaction.user.id) {
				await sendInteractionNotForYou(buttonInteraction.user, buttonInteraction, lng);
				return;
			}

			await handler(buttonInteraction.customId, buttonInteraction, nestedMenus);
		});

		return collector;
	};
}

type AddCitySectionBaseParams = {
	container: ContainerBuilder;
	customId: string;
	buttonLabel: string;
	buttonStyle?: ButtonStyle;
	disabled?: boolean;
};

type AddCitySectionWithTitle = AddCitySectionBaseParams & {
	emote: string;
	title: string;
	description?: string;
};

type AddCitySectionWithText = AddCitySectionBaseParams & {
	text: string;
	emoji?: string;
};

export type AddCitySectionParams = AddCitySectionWithTitle | AddCitySectionWithText;

export function addCitySection(params: AddCitySectionParams): void {
	let text: string;
	let emoji: string | undefined;

	if ("title" in params) {
		text = params.description
			? `${params.emote} **${params.title}**\n${params.description}`
			: `${params.emote} **${params.title}**`;
		emoji = params.emote;
	}
	else {
		text = params.text;
		emoji = params.emoji;
	}

	const button = new ButtonBuilder()
		.setCustomId(params.customId)
		.setLabel(params.buttonLabel)
		.setStyle(params.buttonStyle ?? ReportCityButtonStyles.BACK)
		.setDisabled(params.disabled ?? false);

	if (emoji) {
		button.setEmoji(emoji);
	}

	params.container.addSectionComponents(
		new SectionBuilder()
			.addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
			.setButtonAccessory(button)
	);
}

/**
 * Create a "stay in city" button for use in sub-menu action rows
 */
export function createStayInCityButton(lng: Language): ButtonBuilder {
	return new ButtonBuilder()
		.setCustomId(ReportCityMenuIds.STAY_IN_CITY)
		.setLabel(i18n.t("commands:report.city.reactions.stay.label", { lng }))
		.setEmoji(CrowniclesIcons.city.stay)
		.setStyle(ReportCityButtonStyles.STAY);
}

/**
 * Handle the "stay in city" button click from any sub-menu.
 * Sends the refuse reaction to end the city interaction.
 */
export function handleStayInCityInteraction(
	packet: ReactionCollectorCreationPacket,
	context: PacketContext,
	componentInteraction: MessageComponentInteraction | null
): void {
	const reactionIndex = packet.reactions.findIndex(
		reaction => reaction.type === ReactionCollectorRefuseReaction.name
	);
	if (reactionIndex !== -1) {
		DiscordCollectorUtils.sendReaction(packet, context, context.keycloakId!, componentInteraction, reactionIndex);
	}
}

/**
 * Reasons to show the notary: each one is an action the player can do there
 */
const NOTARY_MENU_REASONS: readonly ((cityData: ReactionCollectorCityData) => boolean)[] = [
	(cityData): boolean => Boolean(cityData.home.manage),
	(cityData): boolean => Boolean(cityData.guildDomainNotary?.isChief),
	(cityData): boolean => Boolean(cityData.apartmentNotary.forSale),
	(cityData): boolean => cityData.apartmentNotary.ownedApartments.length > 0,
	(cityData): boolean => Boolean(cityData.notaryDebt)
];

/**
 * Whether the manage home (notary) menu should be displayed.
 * True when the player can buy/upgrade/move a home, is guild chief in this city,
 * has any apartment-related action available (buy here / claim rent / view owned),
 * or owes a debt since a death, repaid at the notary of every city.
 */
export function shouldShowManageHomeMenu(cityData: ReactionCollectorCityData): boolean {
	return NOTARY_MENU_REASONS.some(hasReason => hasReason(cityData));
}


/**
 * Build the city sub-menus (inns, enchanter, home, manage home)
 */
function addGuildDomainSubMenus(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.guildDomain?.isInCity) {
		return;
	}
	menus.set(ReportCityMenuIds.GUILD_DOMAIN_MENU, getGuildDomainMenu(params));
	for (const [key, menu] of getGuildDomainSubMenus(params)) {
		menus.set(key, menu);
	}
}

function addInnSubMenus(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	for (const inn of cityData.inns || []) {
		menus.set(`${ReportCityMenuIds.INN_PREFIX}${inn.innId}`, getInnMenu({
			...params, innId: inn.innId
		}));
	}
}

function addEnchanterSubMenu(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.enchanter) {
		return;
	}
	menus.set(ReportCityMenuIds.ENCHANTER_MENU, getEnchanterMenu(params));
	if (cityData.enchanter.disenchantableItems.length > 0) {
		menus.set(ReportCityMenuIds.ENCHANTER_DISENCHANT_MENU, getEnchanterDisenchantMenu(params));
	}
}

function addBlacksmithSubMenus(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.blacksmith) {
		return;
	}
	for (const [key, menu] of getBlacksmithMenus(params)) {
		menus.set(key, menu);
	}
}

function addScrapDealerSubMenu(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.scrapDealer) {
		return;
	}
	for (const [key, menu] of getScrapDealerMenus(params)) {
		menus.set(key, menu);
	}
}

function addRoyalBlacksmithSubMenus(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.royalBlacksmith) {
		return;
	}
	for (const [key, menu] of getRoyalBlacksmithMenus(params)) {
		menus.set(key, menu);
	}
}

function addHomeSubMenus(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.home.owned) {
		return;
	}

	/*
	 * In gardenOnly mode (/garden command), the home menu is locked to a close-only
	 * view so the player cannot reach other home features (chest, cooking, bed...)
	 * via the GardenFeatureHandler's "back to home" button.
	 */
	menus.set(HomeMenuIds.HOME_MENU, cityData.gardenOnly ? getMainMenu(params) : getHomeMenu(params));
	for (const [key, menu] of getHomeSubMenus(params)) {
		menus.set(key, menu);
	}
}

function addManageHomeSubMenu(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!shouldShowManageHomeMenu(cityData)) {
		return;
	}
	menus.set(HomeMenuIds.MANAGE_HOME_MENU, getManageHomeMenu(params));
}

function addGuildFoodShopSubMenu(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.guildFoodShop) {
		return;
	}
	menus.set(ReportCityMenuIds.GUILD_FOOD_SHOP_MENU, getGuildFoodShopMenu(params));
}

function addBossArchivistSubMenus(menus: Map<string, CrowniclesNestedMenu>, params: HomeMenuParams, cityData: ReactionCollectorCityData): void {
	if (!cityData.availableServices.includes(CITY_SERVICES.BOSS_ARCHIVIST)) {
		return;
	}
	for (const [key, menu] of getBossArchivistMenus(params)) {
		menus.set(key, menu);
	}
}

function buildCitySubMenus(params: HomeMenuParams): Map<string, CrowniclesNestedMenu> {
	const menus = new Map<string, CrowniclesNestedMenu>();
	const cityData = params.packet.data.data as ReactionCollectorCityData;

	if (cityData.affectionSheet || cityData.doctorPrice) {
		menus.set(ReportCityMenuIds.HEAL_MENU, getHealMenu(params));
	}

	addInnSubMenus(menus, params, cityData);
	addEnchanterSubMenu(menus, params, cityData);
	addBlacksmithSubMenus(menus, params, cityData);
	addScrapDealerSubMenu(menus, params, cityData);
	addRoyalBlacksmithSubMenus(menus, params, cityData);
	addHomeSubMenus(menus, params, cityData);
	addManageHomeSubMenu(menus, params, cityData);
	addGuildDomainSubMenus(menus, params, cityData);
	addGuildFoodShopSubMenu(menus, params, cityData);
	addBossArchivistSubMenus(menus, params, cityData);

	return menus;
}

/**
 * Resolve the initial menu to render and whether a follow-up navigation is needed.
 *
 * In gardenOnly mode (/garden command), the city main menu placeholder is bypassed
 * entirely so the player lands directly on the garden view — preventing a transient
 * "Fermer le jardin"-only flash before the real menu appears.
 *
 * Other flows (e.g. chest deposit/withdraw) still see the city main menu first and
 * navigate to `initialMenu` right after, preserving the existing UX.
 */
function resolveInitialMenu(
	menuParams: HomeMenuParams,
	menus: Map<string, CrowniclesNestedMenu>,
	cityData: ReactionCollectorCityData
): {
	mainMenu: CrowniclesNestedMenu; navigateAfterSend: string | null;
} {
	const hasInitialMenu = Boolean(cityData.initialMenu) && menus.has(cityData.initialMenu!);
	if (cityData.gardenOnly && hasInitialMenu) {
		return {
			mainMenu: menus.get(cityData.initialMenu!)!, navigateAfterSend: null
		};
	}
	return {
		mainMenu: getMainMenu(menuParams),
		navigateAfterSend: hasInitialMenu ? cityData.initialMenu! : null
	};
}

export class ReportCityMenu {
	public static async handleCityCollector(context: PacketContext, packet: ReactionCollectorCreationPacket): Promise<ReactionCollectorReturnTypeOrNull> {
		try {
			return await ReportCityMenu.openCity(context, packet);
		}
		catch (error) {
			// Core is already waiting for a choice. Close this specific city or garden without spending or travelling.
			handleStayInCityInteraction(packet, context, null);
			if (error instanceof MenuSendError) {
				// The interaction has already reported the failure to the player.
				return null;
			}
			throw error;
		}
	}

	private static async openCity(context: PacketContext, packet: ReactionCollectorCreationPacket): Promise<ReactionCollectorReturnTypeOrNull> {
		const interaction = DiscordCache.getInteraction(context.discord!.interaction);
		if (!interaction) {
			throw new Error("Interaction not found");
		}
		const collectorTime = packet.endTime - Date.now();
		const pseudo = await DisplayUtils.getEscapedUsername(context.keycloakId!, interaction.userLanguage);
		const menuParams = {
			context, interaction, packet, collectorTime, pseudo
		};

		const menus = buildCitySubMenus(menuParams);

		const cityData = packet.data.data as ReactionCollectorCityData;
		const {
			mainMenu, navigateAfterSend
		} = resolveInitialMenu(menuParams, menus, cityData);

		const nestedMenus = new CrowniclesNestedMenus(
			mainMenu,
			menus,
			() => {
				PacketUtils.sendPacketToBackend(context, makePacket(ReactionCollectorResetTimerPacketReq, { reactionCollectorId: packet.id }));
			}
		);
		registerCityMessageOwner(interaction, nestedMenus);
		const msg = await nestedMenus.send(interaction);

		if (navigateAfterSend) {
			await nestedMenus.changeMenu(navigateAfterSend);
		}

		const dummyCollector = DiscordCollectorUtils.createCoreLifecycleCollector(msg, packet);
		dummyCollector.on("end", async () => {
			await nestedMenus.stopCurrentCollector();
		});

		return [dummyCollector];
	}
}
