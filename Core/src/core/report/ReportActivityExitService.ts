import { Player } from "../database/game/models/Player";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportSetOffRefusedRes,
	CommandReportSetOffRes,
	CommandReportTravelSummaryRes,
	CommandReportWakeUpRefusedRes,
	CommandReportWakeUpRes,
	ProlongedAffectionData,
	SetOffCostData,
	TimedAffectionData
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	AffectionAfterExit, computeSetOffCost, getForcedWakeTiredness, getSetOffSlowness, SetOffCost, setOffUnderLock, wakeUpUnderLock
} from "../alterations/ActivityExits";
import { ACTIVITY_EXITS } from "../../../../Lib/src/constants/AlterationConstants";
import { getAffectionProlongation } from "../alterations/PlayerAlterations";
import { Effect } from "../../../../Lib/src/types/Effect";
import { Millisecond } from "../../../../Lib/src/utils/TimeUtils";

function toTimedAffectionData(after: AffectionAfterExit): TimedAffectionData {
	return {
		id: after.affection.id,
		endTime: after.endDate.valueOf()
	};
}

function toSetOffCostData(cost: SetOffCost): SetOffCostData {
	return {
		healthCost: cost.healthCost,
		canSetOff: cost.canSetOff
	};
}

/**
 * The affection of the player that the affection of an exit would only prolong, absent when it would take the slot
 */
function prolongedAffectionData(player: Player, exitAffection: Effect, duration: Millisecond, date: Date): { prolongedAffection?: ProlongedAffectionData } {
	const prolongation = getAffectionProlongation(player, exitAffection, duration, date);
	return prolongation
		? {
			prolongedAffection: {
				id: prolongation.affection.id,
				extension: prolongation.extension
			}
		}
		: {};
}

function wakeUpData(player: Player, date: Date): NonNullable<CommandReportTravelSummaryRes["wakeUp"]> {
	const tiredDuration = getForcedWakeTiredness(player, date);
	return {
		tiredDuration,
		...prolongedAffectionData(player, Effect.TIRED, tiredDuration, date)
	};
}

function setOffData(player: Player, date: Date): SetOffCostData {
	return {
		...toSetOffCostData(computeSetOffCost(player, date)),
		...prolongedAffectionData(player, Effect.SLOW, getSetOffSlowness(player, date), date)
	};
}

/**
 * The ways the player can leave their activity right now, for the report: wake up, set off again, with what they cost
 * @param player
 * @param date
 */
export function buildActivityExitsData(player: Player, date: Date): Pick<CommandReportTravelSummaryRes, "wakeUp" | "setOff"> {
	const activity = player.getActivity(date);
	return {
		...activity.allowsExit(ACTIVITY_EXITS.FORCED_WAKE) ? { wakeUp: wakeUpData(player, date) } : {},
		...activity.allowsExit(ACTIVITY_EXITS.SET_OFF) ? { setOff: setOffData(player, date) } : {}
	};
}

/**
 * Wake the player up before the end of their sleep, under their lock
 * @param player
 * @param response
 */
export async function handleWakeUp(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await withLockedPlayerAndMissions(player.id, async lockedPlayer => {
		const awake = await wakeUpUnderLock(lockedPlayer, {
			response,
			notify: true
		});
		response.push(awake
			? makePacket(CommandReportWakeUpRes, { affection: toTimedAffectionData(awake) })
			: makePacket(CommandReportWakeUpRefusedRes, {}));
	});
}

/**
 * Set off again on sore feet, under the lock of the player: the cost is checked again there, the health of the player
 * may have changed since it was shown
 * @param player
 * @param response
 */
export async function handleSetOff(player: Player, response: CrowniclesPacket[]): Promise<void> {
	await withLockedPlayerAndMissions(player.id, async lockedPlayer => {
		const result = await setOffUnderLock(lockedPlayer, {
			response,
			notify: true
		});
		if (result.refusal) {
			response.push(makePacket(CommandReportSetOffRefusedRes, {
				reason: result.refusal,
				...result.cost ? { cost: toSetOffCostData(result.cost) } : {}
			}));
			return;
		}
		response.push(makePacket(CommandReportSetOffRes, {
			healthLost: result.healthLost,
			affection: toTimedAffectionData(result.after)
		}));
	});
}
