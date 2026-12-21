import {
	ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, Message,
	SeparatorBuilder,
	SeparatorSpacingSize,
	TextDisplayBuilder
} from "discord.js";
import {
	ReactionCollectorCityData, ReactionCollectorDoctorReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import { REMEDY_SOURCES } from "../../../../../../Lib/src/constants/AffectionSheetConstants";
import { Language } from "../../../../../../Lib/src/Language";
import { StringUtils } from "../../../../utils/StringUtils";
import {
	CrowniclesNestedMenu,
	CrowniclesNestedMenuCollector,
	CrowniclesNestedMenus
} from "../../../../messages/CrowniclesNestedMenus";
import i18n from "../../../../translations/i18n";
import { DiscordCollectorUtils } from "../../../../utils/DiscordCollectorUtils";
import {
	addCitySection,
	createCityCollector,
	createStayInCityButton,
	handleStayInCityInteraction
} from "../ReportCityMenu";
import {
	ReportCityButtonStyles, ReportCityMenuIds
} from "../ReportCityMenuConstants";
import {
	CityCollectorHandlerParams, CityMenuParams
} from "../ReportCityMenuTypes";
import {
	formatAffectionHeadline, formatAffectionSheet
} from "../../../../utils/AlterationDisplayUtils";

export function hasCityCare(data: ReactionCollectorCityData): boolean {
	return Boolean(data.affectionSheet || data.doctorPrice);
}

/**
 * Whether a remedy of the affection waits at the inn of this city, so that « Se soigner » leads there
 */
function isHealedAtCityInn(data: ReactionCollectorCityData): boolean {
	return Boolean(data.affectionSheet?.remedies.some(remedy => remedy.source === REMEDY_SOURCES.CITY_INN))
		|| Boolean(data.doctorPrice && data.health.current < data.health.max);
}

function addDoctorOffer(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (!data.doctorPrice) {
		return;
	}
	const {
		current, max
	} = data.health;
	const affection = data.affectionSheet;
	addCitySection({
		container,
		title: i18n.t("commands:doctor.title", { lng }),
		emote: CrowniclesIcons.affectionSheet.heal,
		description: StringUtils.joinLines([
			i18n.t("commands:doctor.preview", {
				lng, current, max, gain: max - current
			}),
			affection && i18n.t("commands:doctor.cure", {
				lng, affection: i18n.t(`models:alterations.names.${affection.affectionId}`, { lng })
			}),
			data.notaryDebt && i18n.t("commands:doctor.frozen", { lng })
		]),
		customId: ReportCityMenuIds.DOCTOR_CONFIRM,
		buttonLabel: i18n.t("commands:doctor.confirm", {
			lng, price: data.doctorPrice
		}),
		buttonStyle: ButtonStyle.Success,
		disabled: Boolean(data.notaryDebt)
	});
}

function addInnShortcuts(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (!isHealedAtCityInn(data)) {
		return;
	}
	for (const inn of data.inns ?? []) {
		addCitySection({
			container,
			emote: CrowniclesIcons.city.inn,
			title: i18n.t("commands:report.city.reactions.inn.label", {
				lng, innId: inn.innId
			}),
			customId: `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}${inn.innId}`,
			buttonLabel: i18n.t("commands:report.city.heal.goToInn", { lng }),
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		});
	}
}

function addHealNavigation(container: ContainerBuilder, lng: Language): void {
	container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
	container.addActionRowComponents(
		new ActionRowBuilder<ButtonBuilder>().addComponents(
			new ButtonBuilder()
				.setCustomId(ReportCityMenuIds.BACK_TO_CITY)
				.setLabel(i18n.t("commands:report.city.buttons.backToCity", { lng }))
				.setEmoji(CrowniclesIcons.city.exit)
				.setStyle(ButtonStyle.Secondary),
			createStayInCityButton(lng)
		)
	);
}

async function handleHealMenuInteraction(params: CityCollectorHandlerParams): Promise<void> {
	const {
		selectedValue, buttonInteraction, nestedMenus, context, packet
	} = params;
	if (selectedValue === ReportCityMenuIds.DOCTOR_CONFIRM) {
		const index = packet.reactions.findIndex(reaction => reaction.type === ReactionCollectorDoctorReaction.name);
		if (index === -1 || !context.keycloakId) {
			throw new Error("Missing doctor offer or player in the city collector");
		}
		await DiscordCollectorUtils.deferReply(buttonInteraction);
		DiscordCollectorUtils.sendReaction(packet, context, context.keycloakId, buttonInteraction, index);
		return;
	}
	await DiscordCollectorUtils.deferUpdate(buttonInteraction);
	if (selectedValue.startsWith(ReportCityMenuIds.MAIN_MENU_INN_PREFIX)) {
		const innId = selectedValue.replace(ReportCityMenuIds.MAIN_MENU_INN_PREFIX, "");
		await nestedMenus.changeMenu(`${ReportCityMenuIds.INN_PREFIX}${innId}`);
		return;
	}
	if (selectedValue === ReportCityMenuIds.BACK_TO_CITY) {
		await nestedMenus.changeToMainMenu();
		return;
	}
	if (selectedValue === ReportCityMenuIds.STAY_IN_CITY) {
		handleStayInCityInteraction(packet, context, buttonInteraction);
	}
}

function createHealMenuCollector(params: CityMenuParams): (nestedMenus: CrowniclesNestedMenus, message: Message) => CrowniclesNestedMenuCollector {
	const {
		context, interaction, packet, collectorTime
	} = params;
	return createCityCollector(interaction, collectorTime, async (customId, buttonInteraction, nestedMenus) => {
		await handleHealMenuInteraction({
			selectedValue: customId, buttonInteraction, nestedMenus, context, packet
		});
	});
}

/**
 * « Se soigner » of the city: the sheet of the affection with where to find each remedy, and the way to the inn when a
 * remedy waits there
 * @param params
 */
export function getHealMenu(params: CityMenuParams): CrowniclesNestedMenu {
	const data = params.packet.data.data as ReactionCollectorCityData;
	const lng = params.interaction.userLanguage;
	const container = new ContainerBuilder();

	container.addTextDisplayComponents(
		new TextDisplayBuilder().setContent(StringUtils.joinParagraphs([
			StringUtils.formatHeader(i18n.t("commands:report.city.heal.title", {
				lng, pseudo: params.pseudo
			})),
			data.affectionSheet ? formatAffectionSheet(data.affectionSheet, lng) : i18n.t("commands:doctor.healthOnly", { lng })
		]))
	);
	addInnShortcuts(container, data, lng);
	addDoctorOffer(container, data, lng);
	addHealNavigation(container, lng);

	return {
		containers: [container],
		createCollector: createHealMenuCollector(params)
	};
}

/**
 * The active affection and local remedies, with a shortcut to the full sheet
 * @param container
 * @param data
 * @param lng
 */
export function addAffectionSection(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	if (!hasCityCare(data)) {
		return;
	}
	addCitySection({
		container,
		emote: CrowniclesIcons.affectionSheet.heal,
		title: i18n.t("commands:report.city.heal.label", { lng }),
		description: data.affectionSheet ? formatAffectionHeadline(data.affectionSheet, lng) : i18n.t("commands:doctor.healthOnly", { lng }),
		customId: ReportCityMenuIds.HEAL_MENU,
		buttonLabel: i18n.t(data.doctorPrice ? "commands:doctor.seeCare" : "commands:report.city.heal.button", { lng }),
		buttonStyle: ReportCityButtonStyles.NAVIGATE
	});
}
