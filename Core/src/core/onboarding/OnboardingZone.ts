import Player from "../database/game/models/Player";
import { MapConstants } from "../../../../Lib/src/constants/MapConstants";

/**
 * The newcomer's way through the king's castle passes its gates: from the road to the gates, then from the gates to the
 * reception room. It ends with the hour-long road to a first city. The guests of the winter feast (event 64) ride
 * straight to the reception room, so they are not newcomers there.
 */
export function isOnNewcomerCastleWay(player: Player): boolean {
	const gates = MapConstants.LOCATIONS_IDS.CASTLE_ENTRANCE;
	return player.getPreviousMapId() === gates || player.getDestinationId() === gates;
}
