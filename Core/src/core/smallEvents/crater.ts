import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventCraterPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventCraterPacket";
import { SKY_EVENT_TYPES } from "../../../../Lib/src/constants/SkyConstants";
import { findCraterOnRoad } from "../sky/SkyZone";
import { searchCraterUnderLock } from "../sky/SkyObservation";
import { PacketUtils } from "../utils/PacketUtils";

/**
 * The crater of a fireball: only on the road it fell on, once per player and per fireball
 */
export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: async player => Maps.isOnContinent(player) && await findCraterOnRoad(player) !== null,

	executeSmallEvent: async (player, { response }): Promise<void> => {
		const fireball = await findCraterOnRoad(player);
		if (!fireball) {
			PacketUtils.pushInternalError(response, "No crater on the road of the player");
			return;
		}
		const {
			startMapId, endMapId, impactEnergy
		} = fireball.getPayload<typeof SKY_EVENT_TYPES.FIREBALL>();
		const crater = await searchCraterUnderLock(player, response, fireball);
		response.push(makePacket(SmallEventCraterPacket, {
			fireball: {
				startMapId, endMapId, impactEnergy
			},
			...crater
		}));
	}
};
