import { MapLinkDataController } from "../../../src/data/MapLink";
import { CityDataController } from "../../../src/data/City";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { HomeLevel } from "../../../../Lib/src/types/HomeLevel";
import { EMPTY_SLOTS_PER_CATEGORY } from "../../../../Lib/src/types/HomeFeatures";
import { PlayerValues } from "../database/models/PlayerRowFixture";

export const CITY_ID = "boug_coton";

export const OTHER_CITY_ID = "ville_forte";

const HOUR_MS = 3_600_000;

export function mapOfCity(cityId: string): number {
	return CityDataController.instance.getById(cityId)!.maps[0];
}

export function linkTo(mapId: number): number {
	return MapLinkDataController.instance.getAll().find(link => link.endMap === mapId)!.id;
}

/** A player staying in a city, with an activity over by default. */
export function stayingIn(cityId: string): PlayerValues {
	return {
		insideCity: true,
		mapLinkId: linkTo(mapOfCity(cityId)),
		startTravelDate: new Date(Date.now() - 24 * HOUR_MS),
		effectEndDate: new Date(0),
		effectDuration: 0
	};
}

export function activityEndingIn(effectId: string, hours: number): PlayerValues {
	return {
		effectId,
		effectEndDate: new Date(Date.now() + hours * HOUR_MS),
		effectDuration: 60
	};
}

/** The city as the player finds it: a home with a chest, a doctor, and no apartment for sale. */
export function citySnapshot(overrides: Partial<ReactionCollectorCityData> = {}): ReactionCollectorCityData {
	return {
		mapTypeId: "ci",
		mapLocationId: mapOfCity(CITY_ID),
		availableServices: [],
		energy: {
			current: 10, max: 10
		},
		health: {
			current: 50, max: 100
		},
		doctorPrice: 100,
		home: {
			owned: {
				level: 4,
				features: HomeLevel.LEVEL_4.features,
				chest: {
					chestItems: [],
					depositableItems: [],
					slotsPerCategory: HomeLevel.LEVEL_4.features.chestSlots,
					inventoryCapacity: {
						...EMPTY_SLOTS_PER_CATEGORY, remedyPocketFree: true
					}
				}
			}
		},
		apartmentNotary: { ownedApartments: [] },
		...overrides
	} as ReactionCollectorCityData;
}
