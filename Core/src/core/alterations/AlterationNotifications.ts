import { Op } from "sequelize";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { AlterationsEndedNotificationPacket } from "../../../../Lib/src/packets/notifications/AlterationsEndedNotificationPacket";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Player } from "../database/game/models/Player";
import { PacketUtils } from "../utils/PacketUtils";

/**
 * Claim both timers in one write. A concurrent cure, new timer or report invalidates the
 * snapshot. Only the report settles health, travel and missions, never the notification job.
 */
async function claimEndedAlterations(player: Player, now: Date): Promise<string[]> {
	const activity = player.activityEndPending && player.currentEffectFinished(now) && Effect.getById(player.effectId)?.isActivity();
	const affection = player.affectionEndPending && player.isAffectionDue(now);
	if (!activity && !affection) {
		return [];
	}
	const [claimed] = await Player.update({
		...activity ? { activityEndPending: false } : {},
		...affection ? { affectionEndPending: false } : {}
	}, {
		silent: true,
		where: {
			id: player.id,
			banned: false,
			effectId: player.effectId,
			...activity
				? {
					activityEndPending: true, effectEndDate: player.effectEndDate
				}
				: {},
			...affection
				? {
					affectionEndPending: true,
					affectionId: player.affectionId,
					affectionEndDate: player.affectionEndDate,
					affectionLastsUntilTrigger: false
				}
				: {}
		}
	});
	if (!claimed) {
		return [];
	}
	return [
		...activity ? [player.effectId] : [],
		...affection ? [player.affectionId] : []
	];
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
