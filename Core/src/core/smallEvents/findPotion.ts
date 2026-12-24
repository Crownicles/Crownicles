import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import {
	ItemCategory, ItemNature
} from "../../../../Lib/src/constants/ItemConstants";
import { PlayerMissionsInfos } from "../database/game/models/PlayerMissionsInfo";
import { currentOnboardingMission } from "../onboarding/OnboardingSmallEvents";
import {
	generateRandomItem, giveItemToPlayer
} from "../utils/ItemUtils";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventFindPotionPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventFindPotionPacket";

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,
	executeSmallEvent: async (player, {
		response, context
	}): Promise<void> => {
		// The stop teaching to drink a potion must hand over one that can be drunk
		const mustBeDrinkable = currentOnboardingMission(await PlayerMissionsInfos.getOfPlayer(player.id)) === "drinkPotion";
		const potionGenerated = generateRandomItem({
			itemCategory: ItemCategory.POTION,
			...mustBeDrinkable ? { subType: ItemNature.HEALTH } : {}
		});
		response.push(makePacket(SmallEventFindPotionPacket, {}));
		await giveItemToPlayer(response, context, player, potionGenerated);
	}
};
