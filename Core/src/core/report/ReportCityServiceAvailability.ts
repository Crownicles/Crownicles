import {
	CITY_SERVICES, CityService
} from "../../../../Lib/src/constants/CityServiceConstants";
import { ALTERATION_REMEDIES } from "../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { asMilliseconds } from "../../../../Lib/src/utils/TimeUtils";
import { City } from "../../data/City";
import { getCatchUpSleepMinutes } from "../alterations/ActivityExits";
import { applyAffectionToHealthChange } from "../alterations/AffectionHealth";
import { Player } from "../database/game/models/Player";
import { getNextBedAvailableAt } from "../utils/BedUtils";

export type CityServiceAvailability = Record<CityService, boolean>;

export function getAvailableCityServices(availability: CityServiceAvailability): CityService[] {
	return Object.values(CITY_SERVICES).filter(service => availability[service]);
}

type CityRestData = Pick<ReactionCollectorCityData, "inns" | "nextBedAvailableAt" | "nextMealAvailableAt" | "homeBedHealthGain" | "catchUpSleepMinutes">;
type CityLodging = {
	home: ReactionCollectorCityData["home"];
	weaponEnchantmentId: string | null;
};

function bedHealingPreview(player: Player, weaponEnchantmentId: string | null, date: Date): (amount: number, reason: NumberChangeReason) => number {
	const current = player.getAffection(date);
	const cured = current?.isCuredBy(ALTERATION_REMEDIES.BED);
	const remaining = current?.partialCureOf(ALTERATION_REMEDIES.BED);

	// Both beds cure before healing. A partial cure also clears inherited effects.
	const afterCure = remaining
		? {
			id: remaining.id, effects: remaining.effects
		}
		: null;
	const affection = cured ? afterCure : player.getAffectionOfHealthChange(weaponEnchantmentId);
	const health = player.getHealth();
	const maxHealth = player.getMaxHealth();
	return (amount, reason) => Math.min(maxHealth - health, applyAffectionToHealthChange({
		amount, health, maxHealth, affection, reason
	}).amount);
}

export function buildCityRestData(player: Player, city: City, lodging: CityLodging, date: Date): CityRestData {
	const catchUpSleepMinutes = getCatchUpSleepMinutes(player, date);
	const nextBed = getNextBedAvailableAt(player.lastBedUsedAt, date);
	const nextMeal = player.lastMealAt && player.nextMealAvailableAt();
	const gain = bedHealingPreview(player, lodging.weaponEnchantmentId, date);
	const owned = lodging.home.owned;
	return {
		...catchUpSleepMinutes ? { catchUpSleepMinutes } : {},
		...nextBed && !catchUpSleepMinutes ? { nextBedAvailableAt: asMilliseconds(nextBed) } : {},
		...nextMeal && nextMeal > date.valueOf() ? { nextMealAvailableAt: asMilliseconds(nextMeal) } : {},
		...owned ? { homeBedHealthGain: gain(owned.features.bedHealthRegeneration, NumberChangeReason.HOME_BED) } : {},
		inns: city.inns.map(inn => ({
			innId: inn.id,
			meals: city.getTodayInnMeals(inn, date).map(meal => ({
				mealId: meal.id,
				price: meal.price,
				energy: meal.energy
			})),
			rooms: inn.rooms.map(room => ({
				roomId: room.id,
				price: room.price,
				health: room.health,
				healthGain: gain(room.health, NumberChangeReason.INN_ROOM)
			}))
		}))
	};
}
