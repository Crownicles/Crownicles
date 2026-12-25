import { Player } from "../database/game/models/Player";
import { InventorySlots } from "../database/game/models/InventorySlot";
import { Homes } from "../database/game/models/Home";
import { Apartments } from "../database/game/models/Apartment";
import {
	City, CityDataController
} from "../../data/City";
import { Potion } from "../../data/Potion";
import { getNextBedAvailableAt } from "../utils/BedUtils";
import { getHealthAlert } from "../../../../Lib/src/utils/RespawnUtils";
import { HEALTH_ALERTS } from "../../../../Lib/src/constants/RespawnConstants";
import {
	HealsInReach, HealthAlertData
} from "../../../../Lib/src/types/HealthAlertData";
import { ItemNature } from "../../../../Lib/src/constants/ItemConstants";

async function carriesHealingPotion(player: Player): Promise<boolean> {
	return (await InventorySlots.getOfPlayer(player.id)).some(slot => {
		const item = slot.getItem();
		return item instanceof Potion && item.nature === ItemNature.HEALTH;
	});
}

async function hasBedInCity(player: Player, city: City): Promise<boolean> {
	return (await Homes.getOfPlayer(player.id))?.cityId === city.id
		|| await Apartments.getOfPlayerInCity(player.id, city.id) !== null;
}

/**
 * Whether the city has an inn room the player can pay: a room costs money, refused while it is frozen by a debt at the notary
 */
function canPayInnRoom(player: Player, city: City): boolean {
	return !player.isMoneyFrozen() && city.inns.some(inn => inn.rooms.some(room => room.price <= player.money));
}

/**
 * Heals the player can reach: a healing potion they carry, and the inn room they can pay or the bed of their home or
 * apartment in the city they are heading to, while the bed cooldown is over
 * @param player
 * @param now
 */
async function getHealsInReach(player: Player, now: Date): Promise<HealsInReach> {
	const destinationId = player.getDestinationId();
	const city = destinationId === null ? undefined : CityDataController.instance.getCityByMapId(destinationId);
	const canSleep = city !== undefined && getNextBedAvailableAt(player.lastBedUsedAt, now) === null;
	return {
		potion: await carriesHealingPotion(player),
		inn: canSleep && canPayInnRoom(player, city),
		homeBed: canSleep && await hasBedInCity(player, city)
	};
}

/**
 * Alert of the report when death threatens the player: below the low health share of their max health, with the
 * heals in reach, otherwise a hint when a single loss can kill them
 * @param player
 * @param now
 */
export async function buildHealthAlertData(player: Player, now: Date): Promise<HealthAlertData | undefined> {
	const alert = getHealthAlert({
		health: player.getHealth(),
		maxHealth: player.getMaxHealth(),
		capRatio: player.getHealthLossCapRatio()
	});
	if (alert === null) {
		return undefined;
	}
	if (alert !== HEALTH_ALERTS.LOW_HEALTH) {
		return { alert };
	}
	return {
		alert,
		heals: await getHealsInReach(player, now)
	};
}
