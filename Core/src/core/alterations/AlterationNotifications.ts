import { Op } from "sequelize";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { AlterationsEndedNotificationPacket } from "../../../../Lib/src/packets/notifications/AlterationsEndedNotificationPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Player } from "../database/game/models/Player";
import { PacketUtils } from "../utils/PacketUtils";

type PendingFlags = Pick<Player, "activityEndPending" | "affectionEndPending">;
type TimerSnapshot = PendingFlags & Pick<Player, "effectEndDate" | "affectionId" | "affectionEndDate" | "affectionLastsUntilTrigger">;

function isActivityDue(player: Player, now: Date): boolean {
	return player.activityEndPending && player.currentEffectFinished(now) && Boolean(Effect.getById(player.effectId)?.isActivity());
}

/**
 * Claim both timers in one write. A concurrent cure, new timer or report invalidates the
 * snapshot. Only the report settles health, travel and missions, never the notification job.
 */
async function claimEndedAlterations(player: Player, now: Date): Promise<string[]> {
	const ended: string[] = [];
	const changes: Partial<PendingFlags> = {};
	const timers: Partial<TimerSnapshot> = {};
	if (isActivityDue(player, now)) {
		ended.push(player.effectId);
		changes.activityEndPending = false;
		timers.activityEndPending = true;
		timers.effectEndDate = player.effectEndDate;
	}
	if (player.affectionEndPending && player.isAffectionDue(now)) {
		ended.push(player.affectionId);
		changes.affectionEndPending = false;
		timers.affectionEndPending = true;
		timers.affectionId = player.affectionId;
		timers.affectionEndDate = player.affectionEndDate;
		timers.affectionLastsUntilTrigger = false;
	}
	if (!ended.length) {
		return [];
	}
	const [claimed] = await Player.update(changes, {
		silent: true,
		where: {
			id: player.id,
			banned: false,
			effectId: player.effectId,
			...timers
		}
	});
	return claimed ? ended : [];
}

export async function processDueAlterationNotifications(now = new Date()): Promise<void> {
	const players = await Player.findAll({
		attributes: [
			"id",
			"keycloakId",
			"effectId",
			"effectEndDate",
			"activityEndPending",
			"affectionId",
			"affectionEndDate",
			"affectionEndPending",
			"affectionLastsUntilTrigger"
		],
		where: {
			banned: false,
			effectId: { [Op.notIn]: [Effect.DEAD.id, Effect.NOT_STARTED.id] },
			[Op.or]: [
				{
					activityEndPending: true, effectEndDate: { [Op.lt]: now }
				},
				{
					affectionEndPending: true, affectionLastsUntilTrigger: false, affectionEndDate: { [Op.lte]: now }
				}
			]
		}
	});
	const notifications: AlterationsEndedNotificationPacket[] = [];
	try {
		for (const player of players) {
			const alterationIds = await claimEndedAlterations(player, now);
			if (alterationIds.length) {
				notifications.push(makePacket(AlterationsEndedNotificationPacket, {
					keycloakId: player.keycloakId, alterationIds
				}));
			}
		}
	}
	finally {
		// A later database error must not discard the reminders already claimed.
		if (notifications.length) {
			PacketUtils.sendNotifications(notifications);
		}
	}
}
