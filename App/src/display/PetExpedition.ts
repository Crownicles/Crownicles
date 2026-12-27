import {
	ExpeditionLocation, PetBasicInfo
} from "ws-packets/src/objects/PetExpedition";
import {
	EXPEDITION_LOCATION_TYPES, ExpeditionLocationType
} from "ws-packets/src/fromServer/pet/PetRes";
import { AppIcons } from "@/src/AppIcons";
import { iridescentMark } from "@/src/display/PetDisplay";
import { i18n } from "@/src/translations/i18n";

/** The form of the game texts that agrees with the pet. */
export function expeditionPetContext({ petSex }: Pick<PetBasicInfo, "petSex">): "female" | "male" {
	return petSex === "f" ? "female" : "male";
}

export function expeditionPetName(pet: PetBasicInfo): string {
	const name = pet.petNickname || i18n.t(`models:pets.${pet.petTypeId}`, { context: expeditionPetContext(pet) });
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

/** Some packets carry a biome as a plain string: only a biome this app knows can be named. */
export function isExpeditionLocationType(value: string): value is ExpeditionLocationType {
	return Object.values<string>(EXPEDITION_LOCATION_TYPES).includes(value);
}

function mapLocationExpeditionKey(mapLocationId: number): string {
	return `commands:petExpedition.mapLocationExpeditions.${mapLocationId}`;
}

function knownBiomeTitle({
	mapLocationId, locationType
}: ExpeditionLocation): string {
	return mapLocationId === undefined
		? i18n.t(`models:biomes.${locationType}`)
		: i18n.t(mapLocationExpeditionKey(mapLocationId), { context: locationType });
}

/** A newer server may send a biome this app does not know: the place is then named by the most precise text there is. */
function unknownBiomeTitle({
	mapLocationId, locationType
}: ExpeditionLocation): string {
	const keys = mapLocationId === undefined
		? [`models:biomes.${locationType}`]
		: [
			`${mapLocationExpeditionKey(mapLocationId)}_${locationType}`,
			mapLocationExpeditionKey(mapLocationId),
			`models:map_locations.${mapLocationId}.name`
		];
	return i18n.t(keys.find(key => i18n.exists(key)) ?? "app:expedition.destination");
}

/** The destination's own name, without its landscape emoji: a location mixing several biomes names each of its expeditions after the explored one. */
export function expeditionLocationTitle(location: ExpeditionLocation): string {
	const name = isExpeditionLocationType(location.locationType) ? knownBiomeTitle(location) : unknownBiomeTitle(location);
	return location.isDistantExpedition ? i18n.t("commands:petExpedition.distantExpeditionPrefix", { location: name }) : name;
}

/** What is left of a list of biomes once those of a newer server are left out: they have no name nor image here. */
export function knownBiomes(biomes: readonly string[]): ExpeditionLocationType[] {
	return biomes.filter(isExpeditionLocationType);
}

/** A biome with its landscape emoji, as the expedition screens name it. */
export function biomeName(biome: ExpeditionLocationType): string {
	return i18n.t("app:expedition.locationName", {
		icon: AppIcons.getIcon(`expedition.locations.${biome}`), name: i18n.t(`models:biomes.${biome}`)
	});
}

export function expeditionLocationIcon(location: ExpeditionLocation): string {
	return AppIcons.getIconOrNull(`expedition.locations.${location.locationType}`) ?? AppIcons.getIcon("expedition.map");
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
