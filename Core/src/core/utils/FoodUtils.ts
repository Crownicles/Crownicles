import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import {
	Guild, Guilds
} from "../database/game/models/Guild";
import Player from "../database/game/models/Player";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import { NoFoodSpaceInGuildPacket } from "../../../../Lib/src/packets/utils/NoFoodSpaceInGuildPacket";
import { GiveFoodToGuildPacket } from "../../../../Lib/src/packets/utils/GiveFoodToGuildPacket";
import { PetConstants } from "../../../../Lib/src/constants/PetConstants";
import { PetFood } from "../../../../Lib/src/types/PetFood";

/**
 * Get the corresponding index in the constants of a given pet food
 * @param food
 */
export function getFoodIndexOf(food: string): number {
	return PetConstants.PET_FOOD_BY_ID.indexOf(food as typeof PetConstants.PET_FOOD_BY_ID[number]);
}

/**
 * Food offered to a guild, with the reason logged
 */
export type GuildFoodGift = {
	food: PetFood;
	quantity: number;
	reason: NumberChangeReason;
};

/**
 * Put food in the storage of a guild, or throw all of it away when it does not fit
 * @param response
 * @param guild - The guild, locked by the caller when it can be
 * @param gift
 */
export async function storeFoodInGuild(response: CrowniclesPacket[], guild: Guild, gift: GuildFoodGift): Promise<void> {
	const {
		food, quantity, reason
	} = gift;
	if (guild.isStorageFullFor(food, quantity)) {
		response.push(makePacket(NoFoodSpaceInGuildPacket, {
			food, quantity
		}));
		return;
	}
	guild.addFood(food, quantity, reason);
	await guild.save();
	response.push(makePacket(GiveFoodToGuildPacket, {
		quantity,
		selectedFoodIndex: getFoodIndexOf(food)
	}));
}

/**
 * Give food to the guild of the player, read without any lock: a flow that can lock the guild uses storeFoodInGuild
 */
export async function giveFoodToGuild(response: CrowniclesPacket[], player: Player, selectedFood: string, quantity: number, reason: NumberChangeReason): Promise<void> {
	const guild = await Guilds.getById(player.guildId);
	const food = selectedFood as PetFood;
	if (!guild) {
		response.push(makePacket(NoFoodSpaceInGuildPacket, {
			food, quantity
		}));
		return;
	}
	await storeFoodInGuild(response, guild, {
		food, quantity, reason
	});
}
