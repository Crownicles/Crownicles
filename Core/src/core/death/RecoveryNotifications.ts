import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerRecoveredNotificationPacket } from "../../../../Lib/src/packets/notifications/PlayerRecoveredNotificationPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Player } from "../database/game/models/Player";
import { PacketUtils } from "../utils/PacketUtils";
import { isFullyRecovered } from "./Respawn";

/**
 * Tell each dead player once that they rested long enough: /respawn gives back their whole health. The flag is stored
 * before sending, so that the message is never sent twice
 * @param now
 */
export async function processDueRecoveryNotifications(now = new Date()): Promise<void> {
	const resting = await Player.findAll({
		attributes: [
			"id",
			"keycloakId",
			"effectId",
			"effectEndDate",
			"effectDuration"
		],
		where: {
			convalescenceNotified: false,
			effectId: Effect.DEAD.id,
			banned: false
		}
	});
	const recovered = resting.filter(player => isFullyRecovered(player, now));
	if (recovered.length === 0) {
		return;
	}
	await Player.update({ convalescenceNotified: true }, { where: { id: recovered.map(player => player.id) } });
	PacketUtils.sendNotifications(recovered.map(player => makePacket(PlayerRecoveredNotificationPacket, { keycloakId: player.keycloakId })));
}
