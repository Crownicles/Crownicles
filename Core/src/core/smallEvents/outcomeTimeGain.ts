/* @lockInherited — body runs under loadAndExecuteSmallEvents withLockedPlayerAndMissions callback. */
import { SmallEventFuncs } from "../../data/SmallEvent";
import { makePacket } from "../../../../Lib/src/packets/CrowniclesPacket";
import { TravelTime } from "../maps/TravelTime";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { SmallEventOutcomeTimeGainPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventOutcomeTimeGainPacket";
import { SmallEventDoNothingPacket } from "../../../../Lib/src/packets/smallEvents/SmallEventDoNothingPacket";
import {
	getOutcomeTimeGain, parsePendingTimeGainKey
} from "../../data/events/OutcomeTimeGain";
import { millisecondsToMinutes } from "../../../../Lib/src/utils/TimeUtils";
import {
	asMilliseconds, nowMs
} from "../../../../Lib/src/types/TimeTypes";
import Player from "../database/game/models/Player";

/**
 * Minutes left before the player arrives: a time gain never takes them past their destination
 */
function remainingTravelMinutes(player: Player): number {
	const remaining = TravelTime.getTravelDataSimplified(player, new Date()).travelEndTime - nowMs();
	return Math.max(millisecondsToMinutes(asMilliseconds(remaining)), 0);
}

export const smallEventFuncs: SmallEventFuncs = {
	// Never drawn at random: the report forces it at the first report of the trip a big event outcome started
	canBeExecuted: () => false,
	executeSmallEvent: async (player, { response }): Promise<void> => {
		const reference = player.pendingTimeGain ? parsePendingTimeGainKey(player.pendingTimeGain) : null;
		player.pendingTimeGain = null;
		const amount = reference ? Math.min(getOutcomeTimeGain(reference), remainingTravelMinutes(player)) : 0;
		if (!reference || amount <= 0) {
			response.push(makePacket(SmallEventDoNothingPacket, {}));
			return;
		}
		await TravelTime.timeTravel(player, amount, NumberChangeReason.SMALL_EVENT);
		response.push(makePacket(SmallEventOutcomeTimeGainPacket, {
			amount,
			...reference
		}));
	}
};
