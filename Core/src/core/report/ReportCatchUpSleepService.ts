import { Player } from "../database/game/models/Player";
import { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBedCooldownRes,
	CommandReportCatchUpSleepRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { catchUpSleepUnderLock } from "../alterations/ActivityExits";

/**
 * A bed taken during its cooldown
 */
export type BedDuringCooldown = {
	response: CrowniclesPacket[];
	nextBedAvailableAt: number;
	reason: NumberChangeReason;

	// The price of the bed (the inn room), paid before the sleep
	price?: number;
};

/**
 * A bed taken during its cooldown: a tired player catches up the sleep they skipped and pays the bed, while any other
 * player is told when the beds are available again. Checked under the lock of the player
 * @param player
 * @param bed
 * @returns whether the player caught up their sleep
 */
export async function catchUpSleepOrRefuseBedUnderLock(player: Locked<Player>, bed: BedDuringCooldown): Promise<boolean> {
	const sleepMinutes = await catchUpSleepUnderLock(player, {
		notice: {
			response: bed.response,
			notify: true
		},
		reason: bed.reason
	});
	if (sleepMinutes === null) {
		bed.response.push(makePacket(CommandReportBedCooldownRes, { nextAvailableAt: bed.nextBedAvailableAt }));
		return false;
	}
	if (bed.price) {
		await player.spendMoney({
			response: bed.response,
			amount: bed.price,
			reason: bed.reason
		});
	}
	bed.response.push(makePacket(CommandReportCatchUpSleepRes, {
		sleepMinutes,
		...bed.price ? { moneySpent: bed.price } : {}
	}));
	return true;
}
