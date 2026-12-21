import {
	ButtonStyle, ContainerBuilder, TextDisplayBuilder
} from "discord.js";
import {
	ReactionCollectorCityData, ReactionCollectorDoctorReaction
} from "../../../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { CrowniclesIcons } from "../../../../../../Lib/src/CrowniclesIcons";
import { ShopCurrency } from "../../../../../../Lib/src/constants/ShopConstants";
import { Language } from "../../../../../../Lib/src/Language";
import { StringUtils } from "../../../../utils/StringUtils";
import { CrowniclesNestedMenu } from "../../../../messages/CrowniclesNestedMenus";
import i18n from "../../../../translations/i18n";
import { addCitySection } from "../ReportCityMenu";
import {
	createCityMenuCollector, createCityReactionAction
} from "../CityMenuCollector";
import { addCityServicesNavigation } from "../CityMenuLayout";
import { HomeMenuIds } from "../home/HomeMenuConstants";
import { homeBedOffer } from "../home/BedFeatureHandler";
import { ALTERATION_REMEDIES } from "../../../../../../Lib/src/constants/AlterationConstants";
import {
	ReportCityButtonStyles, ReportCityMenuIds
} from "../ReportCityMenuConstants";
import { CityMenuParams } from "../ReportCityMenuTypes";
import {
	formatAffectionSheet, formatSheetDuration, isInnRemedyReady
} from "../../../../utils/AlterationDisplayUtils";

export function hasCityCare(data: ReactionCollectorCityData): boolean {
	return Boolean(data.affectionSheet || data.doctorPrice);
}

function missingHealth(data: ReactionCollectorCityData, lng: Language): string {
	return i18n.t("commands:doctor.healthOnly", {
		lng, missing: data.health.max - data.health.current
	});
}

function isHealedAtCityInn(data: ReactionCollectorCityData): boolean {
	if (data.notaryDebt) {
		return false;
	}
	const roomRestoresHealth = data.health.current < data.health.max && !data.nextBedAvailableAt;
	return roomRestoresHealth || Boolean(data.affectionSheet?.remedies.some(isInnRemedyReady));
}

function addHomeShortcut(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language, menuIds: Map<string, string>): void {
	const home = data.home.owned;
	if (!home) {
		return;
	}
	const bedCures = data.affectionSheet?.remedies.some(remedy => remedy.remedy === ALTERATION_REMEDIES.BED);
	if (!bedCures && data.health.current >= data.health.max) {
		return;
	}
	menuIds.set(HomeMenuIds.HOME_MENU, HomeMenuIds.HOME_MENU);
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
			i18n.t("commands:shop.itemPrice", {
				lng, price: data.doctorPrice, currency: ShopCurrency.MONEY
			}),
			current < max && i18n.t("commands:doctor.preview", {
				lng, current, max, gain: max - current
			}),
			affection && i18n.t("commands:doctor.cure", {
				lng, affection: i18n.t(`models:alterations.names.${affection.affectionId}`, { lng })
			}),
			data.notaryDebt && i18n.t("commands:doctor.frozen", { lng })
		]),
		customId: ReportCityMenuIds.DOCTOR_CONFIRM,
		buttonLabel: i18n.t("commands:doctor.confirm", { lng }),
		buttonStyle: ButtonStyle.Success,
		disabled: Boolean(data.notaryDebt)
	});
}

function addInnShortcuts(container: ContainerBuilder, data: ReactionCollectorCityData, lng: Language, menuIds: Map<string, string>): void {
	if (!isHealedAtCityInn(data)) {
		return;
	}
	for (const inn of data.inns ?? []) {
		const customId = `${ReportCityMenuIds.MAIN_MENU_INN_PREFIX}${inn.innId}`;
		menuIds.set(customId, `${ReportCityMenuIds.INN_PREFIX}${inn.innId}`);
		addCitySection({
			container,
			emote: CrowniclesIcons.city.inn,
			title: i18n.t(`commands:report.city.inns.names.${inn.innId}`, { lng }),
			customId,
			buttonLabel: i18n.t("commands:report.city.buttons.enter", { lng }),
			buttonStyle: ReportCityButtonStyles.NAVIGATE
		});
	}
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
	const menuIds = new Map<string, string>();
	addHomeShortcut(actions, data, lng, menuIds);
	addInnShortcuts(actions, data, lng, menuIds);
	addDoctorOffer(actions, data, lng);
	addCityServicesNavigation(actions, lng);

	const confirmDoctor = createCityReactionAction(params, {
		isMatching: reaction => reaction.type === ReactionCollectorDoctorReaction.name,
		notFoundError: "Missing doctor offer in the city collector"
	});
	return {
		containers: [consultation, actions],
		createCollector: createCityMenuCollector(params, {
			menuIds,
			backToCityId: ReportCityMenuIds.BACK_TO_CITY,
			actions: new Map([[ReportCityMenuIds.DOCTOR_CONFIRM, confirmDoctor]])
		})
	};
}

/**
 * A short status with a shortcut to the full sheet and treatments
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
		description: data.affectionSheet ? formatSheetDuration(data.affectionSheet, lng) : missingHealth(data, lng),
		customId: ReportCityMenuIds.HEAL_MENU,
		buttonLabel: i18n.t(data.doctorPrice ? "commands:doctor.seeCare" : "commands:report.city.heal.button", { lng }),
		buttonStyle: ReportCityButtonStyles.OPTION
	});
}
