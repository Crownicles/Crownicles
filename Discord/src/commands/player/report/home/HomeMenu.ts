import {
	ButtonInteraction,
	ContainerBuilder, Message,
	SeparatorBuilder, SeparatorSpacingSize,
	TextDisplayBuilder
} from "discord.js";
import i18n from "../../../../translations/i18n";
import { ReactionCollectorCityData } from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { addCityServicesNavigation } from "../CityMenuLayout";
import {
	CrowniclesNestedMenu, CrowniclesNestedMenuCollector, CrowniclesNestedMenuCollectorFactory
} from "../../../../messages/CrowniclesNestedMenus";
import { sendInteractionNotForYou } from "../../../../utils/ErrorUtils";
import { homeFeatureRegistry } from "./HomeFeatureRegistry";
import {
	HomeFeatureHandler, HomeFeatureHandlerContext, HomeMenuParams
} from "./HomeMenuTypes";
import { HomeMenuIds } from "./HomeMenuConstants";
import {
	addCitySection, handleStayInCityInteraction
} from "../ReportCityMenu";
import {
	ReportCityButtonStyles, ReportCityMenuIds
} from "../ReportCityMenuConstants";
import { StringUtils } from "../../../../utils/StringUtils";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";

/**
 * Build the collector factory for a home feature sub-menu: routes the
 * "stay in city" shortcut and otherwise delegates to the feature handler.
 */
function createFeatureSubMenuCollector(
	handler: HomeFeatureHandler,
	handlerContext: HomeFeatureHandlerContext,
	params: HomeMenuParams
): CrowniclesNestedMenuCollectorFactory {
	const lng = params.interaction.userLanguage;
	return (nestedMenus, message): CrowniclesNestedMenuCollector => {
		const componentCollector = message.createMessageComponentCollector({ time: params.collectorTime });

		componentCollector.on("collect", async (componentInteraction: ButtonInteraction) => {
			if (componentInteraction.user.id !== params.interaction.user.id) {
				await sendInteractionNotForYou(componentInteraction.user, componentInteraction, lng);
				return;
			}

			if (componentInteraction.customId === ReportCityMenuIds.STAY_IN_CITY) {
				await DiscordCollectorUtils.deferUpdate(componentInteraction);
				handleStayInCityInteraction(params.packet, params.context, componentInteraction);
				return;
			}

			await handler.handleSubMenuSelection(
				handlerContext,
				componentInteraction.customId,
				componentInteraction,
				nestedMenus
			);
		});

		return componentCollector;
	};
}

/**
 * Creates a sub-menu for a specific home feature
 */
function createFeatureSubMenu(
	handler: HomeFeatureHandler,
	handlerContext: HomeFeatureHandlerContext,
	params: HomeMenuParams
): CrowniclesNestedMenu {
	const container = new ContainerBuilder();

	container.addTextDisplayComponents(
		new TextDisplayBuilder().setContent(
			StringUtils.formatHeader(handler.getSubMenuTitle(handlerContext, params.pseudo))
		)
	);

	container.addTextDisplayComponents(
		new TextDisplayBuilder().setContent(handler.getSubMenuDescription(handlerContext))
	);

	handler.addSubMenuContainerContent(handlerContext, container);

	return {
		containers: [container],
		createCollector: createFeatureSubMenuCollector(handler, handlerContext, params)
	};
}

function buildMainHomeHeader(handlerContext: HomeFeatureHandlerContext, isApartment: boolean, pseudo: string): TextDisplayBuilder {
	const { lng } = handlerContext;
	return new TextDisplayBuilder().setContent(
		StringUtils.formatHeader(i18n.t(
			isApartment
				? "commands:report.city.homes.apartmentTitle"
				: "commands:report.city.homes.homeTitle",
			{
				lng, pseudo
			}
		))
	);
}

function buildMainHomeContainer(
	handlerContext: HomeFeatureHandlerContext,
	isApartment: boolean,
	pseudo: string
): ContainerBuilder {
	const { lng } = handlerContext;
	const container = new ContainerBuilder();

	container.addTextDisplayComponents(buildMainHomeHeader(handlerContext, isApartment, pseudo));
	container.addTextDisplayComponents(new TextDisplayBuilder().setContent(i18n.t(
		isApartment ? "commands:report.city.homes.apartmentIntroduction" : "commands:report.city.homes.homeIntroduction",
		{ lng }
	)));
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));

	for (const option of homeFeatureRegistry.getMenuOptions(handlerContext)) {
		addCitySection({
			container,
			emote: option.emoji,
			title: option.label,
			...option.description ? { description: option.description } : {},
			customId: option.value,
			buttonLabel: option.buttonLabel,
			disabled: option.disabled,
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		});
	}

	addCityServicesNavigation(container, lng, HomeMenuIds.LEAVE_HOME);

	return container;
}

/**
 * Build the collector factory for the main home menu: routes "leave home" and
 * "stay in city" shortcuts and otherwise delegates feature selection to the
 * home feature registry.
 */
function createMainHomeMenuCollector(
	params: HomeMenuParams,
	handlerContext: HomeFeatureHandlerContext
): CrowniclesNestedMenuCollectorFactory {
	const {
		context, interaction, packet, collectorTime
	} = params;
	const lng = interaction.userLanguage;
	return (nestedMenus, message: Message): CrowniclesNestedMenuCollector => {
		const collector = message.createMessageComponentCollector({ time: collectorTime });

		collector.on("collect", async (componentInteraction: ButtonInteraction) => {
			if (componentInteraction.user.id !== interaction.user.id) {
				await sendInteractionNotForYou(componentInteraction.user, componentInteraction, lng);
				return;
			}

			const selectedValue = componentInteraction.customId;

			// Handle leave home
			if (selectedValue === HomeMenuIds.LEAVE_HOME) {
				await DiscordCollectorUtils.deferUpdate(componentInteraction);
				await nestedMenus.changeToMainMenu();
				return;
			}

			// Handle stay in city
			if (selectedValue === ReportCityMenuIds.STAY_IN_CITY) {
				await DiscordCollectorUtils.deferUpdate(componentInteraction);
				handleStayInCityInteraction(packet, context, componentInteraction);
				return;
			}

			// Handle feature selection (each handler decides its own defer strategy)
			await homeFeatureRegistry.handleMainMenuSelection(
				handlerContext,
				selectedValue,
				componentInteraction,
				nestedMenus
			);
		});

		return collector;
	};
}

export function getHomeMenu(params: HomeMenuParams): CrowniclesNestedMenu {
	const {
		context, interaction, packet, collectorTime, pseudo
	} = params;
	const homeData = (packet.data.data as ReactionCollectorCityData).home.owned!;
	const isApartment = Boolean(homeData.isApartment);
	const lng = interaction.userLanguage;

	const handlerContext: HomeFeatureHandlerContext = {
		context,
		packet,
		homeData,
		lng,
		user: interaction.user,
		pseudo,
		collectorTime
	};

	return {
		containers: [buildMainHomeContainer(handlerContext, isApartment, pseudo)],
		createCollector: createMainHomeMenuCollector(params, handlerContext)
	};
}

/**
 * Get all home sub-menus for registration in the nested menu system
 */
export function getHomeSubMenus(params: HomeMenuParams): Map<string, CrowniclesNestedMenu> {
	const {
		context, interaction, packet, collectorTime, pseudo
	} = params;
	const homeData = (packet.data.data as ReactionCollectorCityData).home.owned!;
	const lng = interaction.userLanguage;

	const handlerContext: HomeFeatureHandlerContext = {
		context,
		packet,
		homeData,
		lng,
		user: interaction.user,
		pseudo,
		collectorTime
	};

	const subMenus = new Map<string, CrowniclesNestedMenu>();

	// Create sub-menus for each available feature
	for (const handler of homeFeatureRegistry.getAvailableHandlers(handlerContext)) {
		const option = handler.getMenuOption(handlerContext);
		if (option) {
			subMenus.set(
				option.value,
				createFeatureSubMenu(handler, handlerContext, params)
			);
		}
	}

	return subMenus;
}
