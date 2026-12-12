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
	SetOffCostData,
	TimedAffectionData
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";
import {
	AffectionAfterExit, computeSetOffCost, getForcedWakeTiredness, SetOffCost, setOffUnderLock, wakeUpUnderLock
} from "../alterations/ActivityExits";
import { ACTIVITY_EXITS } from "../../../../Lib/src/constants/AlterationConstants";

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
 * The ways the player can leave their activity right now, for the report: wake up, set off again
 * @param player
 * @param date
 */
export function buildActivityExitsData(player: Player, date: Date): Pick<CommandReportTravelSummaryRes, "wakeUp" | "setOff"> {
	const activity = player.getActivity(date);
	return {
		...activity.allowsExit(ACTIVITY_EXITS.FORCED_WAKE) ? { wakeUp: { tiredDuration: getForcedWakeTiredness(player, date) } } : {},
		...activity.allowsExit(ACTIVITY_EXITS.SET_OFF) ? { setOff: toSetOffCostData(computeSetOffCost(player, date)) } : {}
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
