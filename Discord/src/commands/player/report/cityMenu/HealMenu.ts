import {
	ButtonStyle, ContainerBuilder, Message, TextDisplayBuilder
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
	handleStayInCityInteraction
} from "../ReportCityMenu";
import { addCityServicesNavigation } from "../CityMenuLayout";
import { HomeMenuIds } from "../home/HomeMenuConstants";
import { homeBedOffer } from "../home/BedFeatureHandler";
import { ALTERATION_REMEDIES } from "../../../../../../Lib/src/constants/AlterationConstants";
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

function missingHealth(data: ReactionCollectorCityData, lng: Language): string {
	return i18n.t("commands:doctor.healthOnly", {
		lng, missing: data.health.max - data.health.current
	});
}

/**
 * Whether a remedy of the affection waits at the inn of this city, so that « Se soigner » leads there
 */
function isHealedAtCityInn(data: ReactionCollectorCityData): boolean {
	if (data.notaryDebt) {
		return false;
	}
	if (data.doctorPrice && data.health.current < data.health.max && !data.nextBedAvailableAt) {
		return true;
	}
	return Boolean(data.affectionSheet?.remedies.some(remedy =>
		(remedy.source === REMEDY_SOURCES.CITY_INN || remedy.source === REMEDY_SOURCES.HOME_OR_INN)
		&& (!remedy.availableAt || remedy.availableAt <= Date.now())));
}

function addHomeShortcut(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language): void {
	const home = data.home.owned;
	if (!home) {
		return;
	}
	const bedCures = data.affectionSheet?.remedies.some(remedy => remedy.remedy === ALTERATION_REMEDIES.BED);
	if (!bedCures && data.health.current >= data.health.max) {
		return;
	}
	addCitySection({
		container,
		emote: CrowniclesIcons.city.homeUpgrades.bed,
		title: i18n.t("commands:report.city.heal.freeBed", { lng }),
		...homeBedOffer(data, home, lng),
		customId: HomeMenuIds.HOME_MENU,
		buttonLabel: i18n.t(home.isApartment ? "commands:report.city.buttons.goToApartment" : "commands:report.city.buttons.goHome", { lng }),
		buttonStyle: ReportCityButtonStyles.NAVIGATE
	});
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
			current < max && i18n.t("commands:doctor.preview", {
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
			title: i18n.t(`commands:report.city.inns.names.${inn.innId}`, { lng }),
			customId: `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}${inn.innId}`,
			buttonLabel: i18n.t("commands:report.city.heal.goToInn", { lng }),
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		});
	}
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
	if (selectedValue === HomeMenuIds.HOME_MENU) {
		await nestedMenus.changeMenu(HomeMenuIds.HOME_MENU);
		return;
	}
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

export function getHealMenu(params: CityMenuParams): CrowniclesNestedMenu {
	const data = params.packet.data.data as ReactionCollectorCityData;
	const lng = params.interaction.userLanguage;
	const consultation = new ContainerBuilder().addTextDisplayComponents(
		new TextDisplayBuilder().setContent(StringUtils.joinParagraphs([
			StringUtils.formatHeader(i18n.t("commands:report.city.heal.title", {
				lng, pseudo: params.pseudo
			})),
			data.affectionSheet ? formatAffectionSheet(data.affectionSheet, lng) : missingHealth(data, lng)
		]))
	);

	const actions = new ContainerBuilder().addTextDisplayComponents(
		new TextDisplayBuilder().setContent(StringUtils.formatHeader(i18n.t("commands:report.city.heal.actions", { lng })))
	);
	addHomeShortcut(actions, data, lng);
	addInnShortcuts(actions, data, lng);
	addDoctorOffer(actions, data, lng);
	addCityServicesNavigation(actions, lng);

	return {
		containers: [consultation, actions],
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
		description: data.affectionSheet ? formatAffectionHeadline(data.affectionSheet, lng) : missingHealth(data, lng),
		customId: ReportCityMenuIds.HEAL_MENU,
		buttonLabel: i18n.t(data.doctorPrice ? "commands:doctor.seeCare" : "commands:report.city.heal.button", { lng }),
		buttonStyle: ReportCityButtonStyles.OPTION
	});
}
