import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import { PetEntities } from "../database/game/models/PetEntity";
import { Guilds } from "../database/game/models/Guild";
import {
	PET_ENTITY_GIVE_RETURN, PetConstants
} from "../../../../Lib/src/constants/PetConstants";
import { SmallEventConstants } from "../../../../Lib/src/constants/SmallEventConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { giveFoodToGuild } from "../utils/FoodUtils";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventFindPetPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventFindPetPacket";
import { RandomUtils } from "../../../../Lib/src/utils/RandomUtils";
import { SkyConstants } from "../../../../Lib/src/constants/SkyConstants";
import { isAuroraNightOnRoad } from "../sky/SkyZone";

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,

	// The beasts come out to watch the aurora
	getWeightMultiplier: async player => await isAuroraNightOnRoad(player) ? SkyConstants.AURORA.FIND_PET_WEIGHT_MULTIPLIER : 1,
	executeSmallEvent: async (player, { response }): Promise<void> => {
		const pet = PetEntities.generateRandomPetEntityNotGuild();
		pet.iridescent = await isAuroraNightOnRoad(player);
		let guild;

		// Search if the user has a guild
		try {
			guild = await Guilds.getById(player.guildId);
		}
		catch {
			guild = null;
		}

		// Give pet to player
		const giveReturn = await pet.giveToPlayer(player, response);

		const isPetReceived = giveReturn !== PET_ENTITY_GIVE_RETURN.NO_SLOT;

		// 50 % chance to bring back some meat if the player is in a guild
		const isPetFood = !isPetReceived && Boolean(guild) && RandomUtils.crowniclesRandom.bool();

		response.push(makePacket(SmallEventFindPetPacket, {
			isPetReceived, // No pet received because of lack of space
			petIsReceivedByGuild: giveReturn === PET_ENTITY_GIVE_RETURN.GUILD, // Give to the guild or the player
			isPetFood,
			petTypeID: pet.typeId,
			petSex: pet.sex
		}));
		if (isPetFood) {
			await giveFoodToGuild(response, player, PetConstants.PET_FOOD.CARNIVOROUS_FOOD, SmallEventConstants.FIND_PET.MEAT_AMOUNT, NumberChangeReason.SMALL_EVENT);
		}
	}
};
