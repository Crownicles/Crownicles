import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { PlayerRecoveredNotificationPacket } from "../../../../Lib/src/packets/notifications/PlayerRecoveredNotificationPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Player } from "../database/game/models/Player";
import { PacketUtils } from "../utils/PacketUtils";
import { isFullyRecovered } from "./Respawn";

/**
 * Claim the notification of the death the player was read in: it only succeeds while the player is still dead of the
 * same death and not told yet. A player who came back meanwhile, or died again, is not told for the death that was read
 * @param player
 */
async function claimRecoveryNotification(player: Player): Promise<boolean> {
	const [claimed] = await Player.update({ convalescenceNotified: true }, {
		where: {
			id: player.id,
			convalescenceNotified: false,
			effectId: Effect.DEAD.id,
			effectEndDate: player.effectEndDate
		}
	});
	return claimed === 1;
}

/**
 * Tell each dead player once that they rested long enough: /respawn gives back their whole health. The notification is
 * claimed before sending, so that the message is never sent twice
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
	const told: Player[] = [];
	for (const player of resting.filter(resting => isFullyRecovered(resting, now))) {
		if (await claimRecoveryNotification(player)) {
			told.push(player);
		}
	}
	if (told.length > 0) {
		PacketUtils.sendNotifications(told.map(player => makePacket(PlayerRecoveredNotificationPacket, { keycloakId: player.keycloakId })));
	}
}
