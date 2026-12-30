import type { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import type { Locked } from "../../../../Lib/src/locks/withLockedEntities";
import type { CrowniclesPacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import type { SmallEventWithKarma } from "../../../../Lib/src/packets/smallEvents/SmallEventPacket";
import { getKarmaTier } from "../../../../Lib/src/utils/KarmaUtils";
import type Player from "../database/game/models/Player";

type KarmaChange = {
	amount: number;
	reason: NumberChangeReason;
};

/** Change the karma of the player for their choice, and keep the change on the packet with their new reputation so that they see it, unless their karma was already at its bound. */
export async function applySmallEventKarmaUnderLock(player: Locked<Player>, response: CrowniclesPacket[], packet: SmallEventWithKarma, change: KarmaChange): Promise<void> {
	const applied = await player.addKarma(change.amount, response, change.reason);
	if (applied !== 0) {
		packet.karma = applied;
		packet.karmaTier = getKarmaTier(player.karma);
	}
}
