import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import type { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import type { SmallEventWithDamage } from "../../../../Lib/src/packets/smallEvents/SmallEventPacket";
import type Player from "../database/game/models/Player";
import { extraDamageOf } from "../alterations/AffectionHealth";

/** Keep the total loss on the packet and its breakdown in the same journal entry. */
export async function applySmallEventDamageUnderLock(player: Locked<Player>, response: CrowniclesPacket[], packet: SmallEventWithDamage, damage: number): Promise<number> {
	const change = await player.addHealth({
		amount: -damage,
		reason: NumberChangeReason.SMALL_EVENT,
		response,
		inlineAffectionShare: true
	});
	const extraDamage = extraDamageOf(change);
	if (extraDamage) {
		packet.extraDamage = extraDamage;
	}
	return -change.applied;
}
