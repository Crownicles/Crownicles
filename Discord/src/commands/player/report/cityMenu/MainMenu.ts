import {
	ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, Message,
	MessageComponentInteraction, SeparatorBuilder,
	SeparatorSpacingSize,
	TextDisplayBuilder
} from "discord.js";
import { PacketContext } from "../../../../../../Lib/src/packets/CrowniclesPacket";
import {
	ReactionCollectorCityData,
	ReactionCollectorCityShopReaction,
	ReactionCollectorExitCityReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import {
	ReactionCollectorCreationPacket,
	ReactionCollectorRefuseReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorPacket";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import {
	CITY_SERVICES, CityService
} from "../../../../../../Lib/src/constants/CityServiceConstants";
import { Language } from "../../../../../../Lib/src/Language";
import {
	CrowniclesNestedMenu,
	CrowniclesNestedMenuCollector,
	CrowniclesNestedMenus
} from "../../../../messages/CrowniclesNestedMenus";
import i18n from "../../../../translations/i18n";
import {
	addButtonToRow, DiscordCollectorUtils
} from "../../../../utils/DiscordCollectorUtils";
import { StringUtils } from "../../../../utils/StringUtils";
import { HomeMenuIds } from "../home";
import {
	addCitySection,
	createCityCollector,
	shouldShowManageHomeMenu
} from "../ReportCityMenu";
import {
	ReportCityButtonStyles, ReportCityMenuIds
} from "../ReportCityMenuConstants";
import {
	CityCollectorHandlerParams, CityMenuParams, ManageHomeData
} from "../ReportCityMenuTypes";
import {
	addAffectionSection, hasCityCare
} from "./HealMenu";

type MainMenuCollectorParams = Omit<CityMenuParams, "pseudo">;

function getManageHomeMenuOptionDescription(manage: ManageHomeData, lng: Language): string {
	if (manage.newPrice) {
		return i18n.t("commands:report.city.homes.manageHomeDescriptionNew", { lng });
	}
	if (manage.upgrade) {
		return i18n.t("commands:report.city.homes.manageHomeDescriptionUpgrade", { lng });
	}
	if (manage.movePrice) {
		return i18n.t("commands:report.city.homes.manageHomeDescriptionMove", { lng });
	}
	if (manage.isMaxLevel) {
		return i18n.t("commands:report.city.homes.manageHomeDescriptionMaxLevel", { lng });
	}
	if (manage.requiredPlayerLevelForUpgrade) {
		return i18n.t("commands:report.city.homes.manageHomeDescriptionLevelRequired", {
			lng,
			level: manage.requiredPlayerLevelForUpgrade
		});
	}
	return i18n.t("commands:report.city.homes.manageHomeDescriptionUnavailable", { lng });
}

function cityHeader(data: ReactionCollectorCityData, pseudo: string, lng: Language): TextDisplayBuilder {
	return new TextDisplayBuilder().setContent(StringUtils.joinLines([
		StringUtils.formatHeader(i18n.t("commands:report.city.title", {
			lng, pseudo, mapLocationId: data.mapLocationId, mapTypeId: data.mapTypeId
		})),
		i18n.t("commands:report.city.description", {
			lng,
			health: data.health.current,
			maxHealth: data.health.max,
			energy: data.energy.current,
			maxEnergy: data.energy.max
		}),
		data.minimumCityStayScore
			? i18n.t("commands:report.city.minimumStayScore", {
				lng, count: data.minimumCityStayScore
			})
			: null
	]));
}

function addHomeSection(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (data.home.owned) {
		const labels = data.home.owned.isApartment
			? {
				title: "commands:report.city.homes.goToOwnedApartment",
				description: "commands:report.city.homes.goToOwnedApartmentDescription",
				button: "commands:report.city.buttons.goToApartment"
			}
			: {
				title: "commands:report.city.homes.goToOwnedHome",
				description: "commands:report.city.homes.goToOwnedHomeDescription",
				button: "commands:report.city.buttons.goHome"
			};
		addCitySection({
			container,
			emote: CrowniclesIcons.city.home[data.home.owned.level],
			title: i18n.t(labels.title, { lng }),
			description: i18n.t(labels.description, {
				lng, level: data.home.owned.level
			}),
			customId: HomeMenuIds.HOME_MENU,
			buttonLabel: i18n.t(labels.button, { lng }),
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		});
	}

	if (data.notaryDebt) {
		addCitySection({
			container,
			emote: CrowniclesIcons.city.apartmentNotary.repayDebt,
			title: i18n.t("commands:report.debt.title", { lng }),
			description: i18n.t("commands:report.city.homes.notaryDebt.shortcut", {
				lng, debt: data.notaryDebt.debt
			}),
			customId: HomeMenuIds.MANAGE_HOME_MENU,
			buttonLabel: i18n.t("commands:report.city.homes.notaryDebt.visitButtonLabel", { lng }),
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		});
	}
	else if (shouldShowManageHomeMenu(data)) {
		addCitySection({
			container,
			emote: CrowniclesIcons.city.manageHome,
			title: i18n.t("commands:report.city.homes.manageHome", { lng }),
			description: data.home.manage ? getManageHomeMenuOptionDescription(data.home.manage, lng) : undefined,
			customId: HomeMenuIds.MANAGE_HOME_MENU,
			buttonLabel: i18n.t("commands:report.city.buttons.seeNotary", { lng })
		});
	}
}

type CityServiceDefinition = {
	emote: string;
	titleKey: string;
	descriptionKey: string;
	customId: string;
	buttonLabelKey: string;
	buttonStyle?: ButtonStyle;
};

const CITY_SERVICE_DEFINITIONS: Record<CityService, CityServiceDefinition> = {
	[CITY_SERVICES.BLACKSMITH]: {
		emote: CrowniclesIcons.city.services.blacksmith,
		titleKey: "commands:report.city.blacksmith.menuLabel",
		descriptionKey: "commands:report.city.blacksmith.menuDescription",
		customId: ReportCityMenuIds.BLACKSMITH_MENU,
		buttonLabelKey: "commands:report.city.buttons.enterForge"
	},
	[CITY_SERVICES.SCRAP_DEALER]: {
		emote: CrowniclesIcons.city.services.scrapDealer,
		titleKey: "commands:report.city.scrapDealer.menuLabel",
		descriptionKey: "commands:report.city.scrapDealer.menuDescription",
		customId: ReportCityMenuIds.SCRAP_DEALER_MENU,
		buttonLabelKey: "commands:report.city.buttons.meetScrapDealer"
	},
	[CITY_SERVICES.ROYAL_BLACKSMITH]: {
		emote: CrowniclesIcons.city.services.royalBlacksmith,
		titleKey: "commands:report.city.royalBlacksmith.menuLabel",
		descriptionKey: "commands:report.city.royalBlacksmith.menuDescription",
		customId: ReportCityMenuIds.ROYAL_BLACKSMITH_MENU,
		buttonLabelKey: "commands:report.city.royalBlacksmith.enterButton"
	},
	[CITY_SERVICES.ENCHANTER]: {
		emote: CrowniclesIcons.city.services.enchanter,
		titleKey: "commands:report.city.reactions.enchanter.label",
		descriptionKey: "commands:report.city.reactions.enchanter.description",
		customId: ReportCityMenuIds.ENCHANTER_MENU,
		buttonLabelKey: "commands:report.city.buttons.talkToEnchanter"
	},
	[CITY_SERVICES.BOSS_ARCHIVIST]: {
		emote: CrowniclesIcons.city.services.bossArchivist,
		titleKey: "commands:report.city.bossArchivist.serviceTitle",
		descriptionKey: "commands:report.city.bossArchivist.serviceDescription",
		customId: ReportCityMenuIds.BOSS_ARCHIVIST_MENU,
		buttonLabelKey: "commands:report.city.bossArchivist.visit",
		buttonStyle: ReportCityButtonStyles.OPTION
	}
};

function addServicesSection(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (data.availableServices.length === 0) {
		return;
	}
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	for (const serviceKey of data.availableServices) {
		const service = CITY_SERVICE_DEFINITIONS[serviceKey];
		const frozen = Boolean(data.notaryDebt) && (serviceKey === CITY_SERVICES.BLACKSMITH || serviceKey === CITY_SERVICES.ROYAL_BLACKSMITH);
		addCitySection({
			container,
			emote: service.emote,
			title: i18n.t(service.titleKey, { lng }),
			description: i18n.t(service.descriptionKey, { lng }),
			disabled: frozen,
			customId: service.customId,
			buttonLabel: i18n.t(service.buttonLabelKey, { lng }),
			...service.buttonStyle !== undefined ? { buttonStyle: service.buttonStyle } : {}
		});
	}
}

function addShopsSection(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (!data.shops?.length) {
		return;
	}
	const rows = [new ActionRowBuilder<ButtonBuilder>()];
	const lines: string[] = [];
	for (const {
		shopId, isEmpty
	} of data.shops) {
		const emote = CrowniclesIcons.city.shops[shopId] ?? CrowniclesIcons.city.shops.generalShop;
		const label = i18n.t(`commands:report.city.shops.${shopId}.label`, { lng });
		lines.push(i18n.t("commands:report.city.shopLine", {
			lng,
			emote,
			label,
			description: i18n.t(isEmpty ? "commands:report.city.shopEmptyDescription" : `commands:report.city.shops.${shopId}.description`, { lng })
		}));
		addButtonToRow(rows, new ButtonBuilder()
			.setCustomId(`${ReportCityMenuIds.CITY_SHOP_PREFIX}${shopId}`)
			.setEmoji(emote)
			.setLabel(label)
			.setDisabled(Boolean(isEmpty))
			.setStyle(ReportCityButtonStyles.OPTION));
	}
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	container.addTextDisplayComponents(new TextDisplayBuilder().setContent(StringUtils.joinLines(lines)));
	container.addActionRowComponents(...rows);
}

function addRestSection(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (!data.inns?.length && !hasCityCare(data)) {
		return;
	}
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	addAffectionSection(container, data, lng);
	for (const inn of data.inns ?? []) {
		addCitySection({
			container,
			emote: CrowniclesIcons.city.inn,
			title: i18n.t(`commands:report.city.inns.names.${inn.innId}`, { lng }),
			description: i18n.t("commands:report.city.reactions.inn.description", { lng }),
			disabled: Boolean(data.notaryDebt),
			customId: `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}${inn.innId}`,
			buttonLabel: i18n.t("commands:report.city.buttons.sitDown", { lng })
		});
	}
}

type GuildShortcutEntry = {
	emote: string;
	titleKey: string;
	descriptionKey: string;
	guildName: string;
	customId: string;
	buttonLabelKey: string;
	buttonStyle: ButtonStyle;
};

function addGuildShortcutSection(container: ContainerBuilder, entry: GuildShortcutEntry, lng: Language): void {
	addCitySection({
		container,
		emote: entry.emote,
		title: i18n.t(entry.titleKey, { lng }),
		description: i18n.t(entry.descriptionKey, {
			lng, guildName: entry.guildName
		}),
		customId: entry.customId,
		buttonLabel: i18n.t(entry.buttonLabelKey, { lng }),
		buttonStyle: entry.buttonStyle
	});
}

function addGuildSections(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (data.guildDomain?.isInCity) {
		addGuildShortcutSection(container, {
			emote: CrowniclesIcons.city.guildDomain.menu,
			titleKey: "commands:report.city.guildDomain.label",
			descriptionKey: "commands:report.city.guildDomain.description",
			guildName: data.guildDomain.guildName,
			customId: ReportCityMenuIds.GUILD_DOMAIN_MENU,
			buttonLabelKey: "commands:report.city.buttons.visitDomain",
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		}, lng);
	}
	if (data.guildFoodShop) {
		addGuildShortcutSection(container, {
			emote: CrowniclesIcons.expedition.food,
			titleKey: "commands:report.city.guildFoodShop.label",
			descriptionKey: "commands:report.city.guildFoodShop.description",
			guildName: data.guildFoodShop.guildName,
			customId: ReportCityMenuIds.GUILD_FOOD_SHOP_MENU,
			buttonLabelKey: "commands:report.city.buttons.visitFoodShop",
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		}, lng);
	}
}

function addPersonalSection(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	const hasHomeAccess = data.home.owned || shouldShowManageHomeMenu(data);
	const hasGuildAccess = data.guildDomain?.isInCity || data.guildFoodShop;
	if (!hasHomeAccess && !hasGuildAccess) {
		return;
	}
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	addHomeSection(container, data, lng);
	addGuildSections(container, data, lng);
}

type ExitStayButtonConfig = {
	customId: string;
	labelKey: string;
	emoji: string;
	style: ButtonStyle;
};

const EXIT_STAY_BUTTON_CONFIGS: Record<string, ExitStayButtonConfig> = {
	[ReactionCollectorExitCityReaction.name]: {
		customId: ReportCityMenuIds.MAIN_MENU_EXIT_CITY,
		labelKey: "commands:report.city.reactions.exit.label",
		emoji: CrowniclesIcons.city.exit,
		style: ReportCityButtonStyles.EXIT
	},
	[ReactionCollectorRefuseReaction.name]: {
		customId: ReportCityMenuIds.MAIN_MENU_STAY_CITY,
		labelKey: "commands:report.city.reactions.stay.label",
		emoji: CrowniclesIcons.collectors.refuse,
		style: ReportCityButtonStyles.STAY
	}
};

function addExitStayButtons(container: ContainerBuilder, packet: ReactionCollectorCreationPacket, lng: Language): void {
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	const actionRow = new ActionRowBuilder<ButtonBuilder>();

	for (const reaction of packet.reactions) {
		const config = EXIT_STAY_BUTTON_CONFIGS[reaction.type];
		if (config) {
			actionRow.addComponents(new ButtonBuilder()
				.setCustomId(config.customId)
				.setLabel(i18n.t(config.labelKey, { lng }))
				.setEmoji(config.emoji)
				.setStyle(config.style));
		}
	}

	container.addActionRowComponents(actionRow);
}

const MAIN_MENU_NAVIGATION_TARGETS = new Set<string>([
	ReportCityMenuIds.HEAL_MENU,
	ReportCityMenuIds.ENCHANTER_MENU,
	ReportCityMenuIds.BOSS_ARCHIVIST_MENU,
	HomeMenuIds.HOME_MENU,
	HomeMenuIds.MANAGE_HOME_MENU,
	ReportCityMenuIds.BLACKSMITH_MENU,
	ReportCityMenuIds.SCRAP_DEALER_MENU,
	ReportCityMenuIds.ROYAL_BLACKSMITH_MENU,
	ReportCityMenuIds.GUILD_DOMAIN_MENU,
	ReportCityMenuIds.GUILD_FOOD_SHOP_MENU
]);

const MAIN_MENU_REACTION_ROUTES: Record<string, string> = {
	[ReportCityMenuIds.MAIN_MENU_EXIT_CITY]: ReactionCollectorExitCityReaction.name,
	[ReportCityMenuIds.MAIN_MENU_STAY_CITY]: ReactionCollectorRefuseReaction.name
};

type SendReactionParams = {
	reactionType: string;
	componentInteraction: MessageComponentInteraction;
	context: PacketContext;
	packet: ReactionCollectorCreationPacket;
	predicate?: (reaction: {
		type: string; data: unknown;
	}) => boolean;
};

function sendReactionForType(params: SendReactionParams): void {
	const {
		reactionType, componentInteraction, context, packet, predicate
	} = params;
	const reactionIndex = packet.reactions.findIndex(reaction =>
		reaction.type === reactionType && (predicate ? predicate(reaction) : true));
	if (reactionIndex !== -1) {
		DiscordCollectorUtils.sendReaction(packet, context, context.keycloakId!, componentInteraction, reactionIndex);
	}
}

function handleShopSelection(
	selectedValue: string,
	componentInteraction: MessageComponentInteraction,
	context: PacketContext,
	packet: ReactionCollectorCreationPacket
): void {
	const shopId = selectedValue.replace(ReportCityMenuIds.CITY_SHOP_PREFIX, "");
	sendReactionForType({
		reactionType: ReactionCollectorCityShopReaction.name,
		componentInteraction,
		context,
		packet,
		predicate: reaction => (reaction.data as ReactionCollectorCityShopReaction).shopId === shopId
	});
}

async function handleMainMenuSelection(params: CityCollectorHandlerParams): Promise<void> {
	const {
		selectedValue, buttonInteraction: componentInteraction, nestedMenus, context, packet
	} = params;

	if (MAIN_MENU_NAVIGATION_TARGETS.has(selectedValue)) {
		await nestedMenus.changeMenu(selectedValue);
		return;
	}

	if (selectedValue.startsWith(ReportCityMenuIds.CITY_SHOP_PREFIX)) {
		if (!nestedMenus.beginMessageHandoff()) {
			return;
		}
		handleShopSelection(selectedValue, componentInteraction, context, packet);

		/*
		 * The shop packet about to arrive takes ownership of the city message.
		 * The pending handoff keeps this collector responsive during the network
		 * round trip, then prevents Core's stop packet from overwriting the shop.
		 */
		return;
	}

	if (selectedValue.startsWith(ReportCityMenuIds.MAIN_MENU_INN_PREFIX)) {
		const innId = selectedValue.replace(ReportCityMenuIds.MAIN_MENU_INN_PREFIX, "");
		await nestedMenus.changeMenu(`${ReportCityMenuIds.INN_PREFIX}${innId}`);
		return;
	}

	if (MAIN_MENU_REACTION_ROUTES[selectedValue]) {
		sendReactionForType({
			reactionType: MAIN_MENU_REACTION_ROUTES[selectedValue], componentInteraction, context, packet
		});
	}
}

function createMainMenuCollector(
	params: MainMenuCollectorParams
): (nestedMenus: CrowniclesNestedMenus, message: Message) => CrowniclesNestedMenuCollector {
	const {
		context, interaction, packet, collectorTime
	} = params;
	return createCityCollector(interaction, collectorTime, async (customId, buttonInteraction, nestedMenus) => {
		await DiscordCollectorUtils.deferUpdate(buttonInteraction);
		await handleMainMenuSelection({
			selectedValue: customId, buttonInteraction, nestedMenus, context, packet
		});
	});
}

export function getMainMenu(params: CityMenuParams): CrowniclesNestedMenu {
	const data = params.packet.data.data as ReactionCollectorCityData;
	const lng = params.interaction.userLanguage;

	const container = new ContainerBuilder();

	if (data.gardenOnly) {
		container.addTextDisplayComponents(
			new TextDisplayBuilder().setContent(
				StringUtils.formatHeader(i18n.t("commands:garden.title", {
					lng, pseudo: params.pseudo
				}))
			)
		);
		container.addTextDisplayComponents(
			new TextDisplayBuilder().setContent(
				i18n.t("commands:garden.description", { lng })
			)
		);
		const closeRow = new ActionRowBuilder<ButtonBuilder>();
		closeRow.addComponents(new ButtonBuilder()
			.setCustomId(ReportCityMenuIds.MAIN_MENU_STAY_CITY)
			.setLabel(i18n.t("commands:garden.close", { lng }))
			.setEmoji(CrowniclesIcons.collectors.refuse)
			.setStyle(ReportCityButtonStyles.STAY));
		container.addActionRowComponents(closeRow);

		return {
			containers: [container],
			createCollector: createMainMenuCollector({
				context: params.context,
				interaction: params.interaction,
				packet: params.packet,
				collectorTime: params.collectorTime
			})
		};
	}

	container.addTextDisplayComponents(cityHeader(data, params.pseudo, lng));
	addRestSection(container, data, lng);
	addPersonalSection(container, data, lng);
	addServicesSection(container, data, lng);
	addShopsSection(container, data, lng);
	addExitStayButtons(container, params.packet, lng);

	return {
		containers: [container],
		createCollector: createMainMenuCollector({
			context: params.context,
			interaction: params.interaction,
			packet: params.packet,
			collectorTime: params.collectorTime
		})
	};
}
