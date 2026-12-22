import { SmallEventFuncs } from "../../data/SmallEvent";
import { Maps } from "../maps/Maps";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { SmallEventReputationPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventReputationPacket";
import { getKarmaTier } from "../../../../Lib/src/utils/KarmaUtils";

export const smallEventFuncs: SmallEventFuncs = {
	canBeExecuted: Maps.isOnContinent,
	executeSmallEvent: (player, { response }): void => {
		response.push(makePacket(SmallEventReputationPacket, { tier: getKarmaTier(player.karma) }));
	}
};
