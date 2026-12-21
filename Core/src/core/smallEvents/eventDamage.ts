import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import type { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import type Player from "../database/game/models/Player";

/** The journal reports the loss once, after the hit cap, affections and remaining HP. */
export async function applySmallEventDamageUnderLock(player: Locked<Player>, response: CrowniclesPacket[], damage: number): Promise<number> {
	const { applied } = await player.addHealth({
		amount: -damage,
		reason: NumberChangeReason.SMALL_EVENT,
		response,
		inlineAffectionShare: true
	});
	return -applied;
}
