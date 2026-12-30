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
import {
	ACTIVITY_EXITS, ALTERATION_END_CAUSES
} from "../../../../Lib/src/constants/AlterationConstants";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import { PlayerAlterationEndedPacket } from "../../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import {
	AffectionProlongation, getAffectionProlongation
} from "../alterations/PlayerAlterations";
import { Effect } from "../../../../Lib/src/types/Effect";
import { pendingTriggerData } from "../alterations/AffectionSheet";

function toTimedAffectionData(player: Player, after: AffectionAfterExit): TimedAffectionData {
	return {
		id: after.affection.id,
		...pendingTriggerData(player, after.affection),
		endTime: after.endDate.valueOf()
	};
}

type ExitNotices = Pick<CommandReportWakeUpRes, "affectionNotice" | "recovery">;

// A forced wake can otherwise send three separate messages describing the same action.
function collectExitNotices(packets: CrowniclesPacket[], response: CrowniclesPacket[]): ExitNotices {
	const notices: ExitNotices = {};
	for (const packet of packets) {
		if (packet instanceof PlayerAffectionFallenPacket) {
			notices.affectionNotice = packet;
		}
		else if (packet instanceof PlayerAlterationEndedPacket && packet.cause === ALTERATION_END_CAUSES.FORCED_WAKE) {
			notices.recovery = {
				...packet.healthRecovered ? { healthRecovered: packet.healthRecovered } : {},
				...packet.healthAffectionShare ? { healthAffectionShare: packet.healthAffectionShare } : {}
			};
		}
		else {
			response.push(packet);
		}
	}
	return notices;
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
function prolongedAffectionData(prolongation: AffectionProlongation | null): { prolongedAffection?: ProlongedAffectionData } {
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

	// A dead drunk character woken up early is only drunk: the tiredness meets that affection, see wakeUpUnderLock
	const affection = player.getAffection(date);
	return {
		tiredDuration,
		...prolongedAffectionData(getAffectionProlongation(player, {
			affection: Effect.TIRED,
			duration: tiredDuration
		}, date, affection?.fallsAsleep?.wokenEarlyAs ?? affection))
	};
}

function setOffData(player: Player, date: Date): SetOffCostData {
	return {
		...toSetOffCostData(computeSetOffCost(player, date)),
		...prolongedAffectionData(getAffectionProlongation(player, {
			affection: Effect.SLOW,
			duration: getSetOffSlowness(player, date)
		}, date))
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
		const packets: CrowniclesPacket[] = [];
		const awake = await wakeUpUnderLock(lockedPlayer, {
			response: packets,
			notify: true
		});
		const notices = collectExitNotices(packets, response);
		response.push(awake
			? makePacket(CommandReportWakeUpRes, {
				affection: toTimedAffectionData(lockedPlayer, awake), ...notices
			})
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
		const packets: CrowniclesPacket[] = [];
		const result = await setOffUnderLock(lockedPlayer, {
			response: packets,
			notify: true
		});
		const notices = collectExitNotices(packets, response);
		if (result.refusal) {
			response.push(makePacket(CommandReportSetOffRefusedRes, {
				reason: result.refusal,
				...result.cost ? { cost: toSetOffCostData(result.cost) } : {}
			}));
			return;
		}
		response.push(makePacket(CommandReportSetOffRes, {
			...notices,
			healthLost: result.healthLost,
			...result.extraDamage ? { extraDamage: result.extraDamage } : {},
			affection: toTimedAffectionData(lockedPlayer, result.after)
		}));
	});
}
