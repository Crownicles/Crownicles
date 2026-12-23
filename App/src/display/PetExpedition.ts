import {
	ExpeditionLocation, PetBasicInfo
} from "ws-packets/src/objects/PetExpedition";
import {
	EXPEDITION_LOCATION_TYPES, ExpeditionLocationType
} from "ws-packets/src/fromServer/pet/PetRes";
import { AppIcons } from "@/src/AppIcons";
import { iridescentMark } from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";

export function expeditionPetName(pet: PetBasicInfo): string {
	const name = pet.petNickname || i18n.t(`models:pets.${pet.petTypeId}`, { context: pet.petSex === "f" ? "female" : "male" });
	return name + iridescentMark(pet.iridescent);
}

export function expeditionPetIcon(pet: PetBasicInfo): string {
	return AppIcons.getIcon(`pets.${pet.petTypeId}.${pet.petSex === "f" ? "emoteFemale" : "emoteMale"}`);
}

export function expeditionPetLabel(pet: PetBasicInfo): string {
	return i18n.t("app:pet.name", {
		icon: expeditionPetIcon(pet), name: expeditionPetName(pet)
	});
}

/** The destination's own name, without its landscape emoji: a location mixing several biomes names each of its expeditions after the explored one. */
export function expeditionLocationTitle(location: ExpeditionLocation): string {
	const name = location.mapLocationId === undefined
		? i18n.t(`models:biomes.${location.locationType}`)
		: i18n.t(`commands:petExpedition.mapLocationExpeditions.${location.mapLocationId}`, { context: location.locationType });
	return location.isDistantExpedition ? i18n.t("commands:petExpedition.distantExpeditionPrefix", { location: name }) : name;
}

/** Some packets carry a biome as a plain string: only a biome this app knows can be named. */
export function isExpeditionLocationType(value: string): value is ExpeditionLocationType {
	return Object.values<string>(EXPEDITION_LOCATION_TYPES).includes(value);
}

/** A biome with its landscape emoji, as the expedition screens name it. */
export function biomeName(biome: ExpeditionLocationType): string {
	return i18n.t("app:expedition.locationName", {
		icon: AppIcons.getIcon(`expedition.locations.${biome}`), name: i18n.t(`models:biomes.${biome}`)
	});
}

export function expeditionLocationIcon(location: ExpeditionLocation): string {
	return AppIcons.getIcon(`expedition.locations.${location.locationType}`);
}

export function expeditionLocationName(location: ExpeditionLocation): string {
	return i18n.t("app:expedition.locationName", {
		icon: expeditionLocationIcon(location), name: expeditionLocationTitle(location)
	});
}

export function expeditionRisk(category: string): string {
	return i18n.t("app:expedition.locationName", {
		icon: AppIcons.getIcon(`expedition.risk.${category}`), name: i18n.t(`commands:petExpedition.riskCategories.${category}`)
	});
}

/** How much of the expedition has gone by; full once the pet is back. */
export function expeditionProgress(expedition: {
	startTime: number; endTime: number;
}, currentTime: number): number {
	const duration = expedition.endTime - expedition.startTime;
	if (duration <= 0) {
		return 1;
	}
	return Math.min(Math.max((currentTime - expedition.startTime) / duration, 0), 1);
}
