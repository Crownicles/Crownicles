import { fromServerTranslator } from "../FromServerTranslator";
import { PacketContext } from "../../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportBigEventFightResultRes, CommandReportBigEventResultRes, CommandReportChooseDestinationRes, CommandReportStayInCity, CommandReportTravelSummaryRes
} from "../../../../../Lib/src/packets/commands/CommandReportPacket";
import { asyncMakeFromServerPacket } from "../../../../../WsPackets/src/MakePackets";
import {
	ReportBigEventFightResultRes, ReportBigEventResultRes
} from "../../../../../WsPackets/src/fromServer/report/ReportBigEventResultRes";
import { ReportTravelSummaryRes } from "../../../../../WsPackets/src/fromServer/report/ReportTravelSummaryRes";
import { ReportStayInCity } from "../../../../../WsPackets/src/fromServer/report/ReportStayInCity";
import { ReportDestinationRes } from "../../../../../WsPackets/src/fromServer/report/ReportDestinationRes";
import {
	affectionSheet, optionalAffectionNotice
} from "../AffectionDisplay";

type OutcomeConsequences = Pick<ReportBigEventResultRes, "moneyBlessingBonus" | "extraDamage" | "debtNowRepayable" | "affectionNotice">;

/** What an outcome of a big event and the fight it may start tell the same way. */
function outcomeConsequences(packet: CommandReportBigEventResultRes | CommandReportBigEventFightResultRes): OutcomeConsequences {
	return {
		...packet.moneyBlessingBonus ? { moneyBlessingBonus: packet.moneyBlessingBonus } : {},
		...packet.extraDamage ? { extraDamage: packet.extraDamage } : {},
		...packet.debtNowRepayable ? { debtNowRepayable: true } : {},
		...optionalAffectionNotice(packet.affectionNotice)
	};
}

export default class ReportCommandServerTranslator {
	@fromServerTranslator(CommandReportTravelSummaryRes, ReportTravelSummaryRes)
	public static translate(_context: PacketContext, packet: CommandReportTravelSummaryRes): Promise<ReportTravelSummaryRes> {
		return asyncMakeFromServerPacket(ReportTravelSummaryRes, {
			startMap: packet.startMap,
			endMap: packet.endMap,
			startTime: packet.startTime,
			arriveTime: packet.arriveTime,
			lastStopTime: packet.lastStopTime,
			nextStopTime: packet.nextStopTime,
			isOnBoat: packet.isOnBoat,
			...packet.effect === undefined ? {} : { effect: packet.effect },
			...packet.effectDuration === undefined ? {} : { effectDuration: packet.effectDuration },
			...packet.effectEndTime === undefined ? {} : { effectEndTime: packet.effectEndTime },
			points: packet.points,
			energy: packet.energy,
			...packet.lastSmallEventId === undefined ? {} : { lastSmallEventId: packet.lastSmallEventId },
			...packet.tokens === undefined ? {} : { tokens: packet.tokens },
			...packet.affectionSheet ? { affectionSheet: affectionSheet(packet.affectionSheet) } : {},
			...packet.wakeUp ? { wakeUp: packet.wakeUp } : {},
			...packet.setOff ? { setOff: packet.setOff } : {},
			isInCity: packet.isInCity,
			...packet.healthAlert ? { healthAlert: packet.healthAlert } : {},
			...packet.debt === undefined ? {} : { debt: packet.debt },
			...packet.debtShortfall === undefined ? {} : { debtShortfall: packet.debtShortfall }
		});
	}

	@fromServerTranslator(CommandReportBigEventResultRes, ReportBigEventResultRes)
	public static translateBigEventResult(_context: PacketContext, packet: CommandReportBigEventResultRes): Promise<ReportBigEventResultRes> {
		return asyncMakeFromServerPacket(ReportBigEventResultRes, {
			eventId: packet.eventId,
			possibilityId: packet.possibilityId,
			outcomeId: packet.outcomeId,
			score: packet.score,
			experience: packet.experience,
			...packet.effect === undefined ? {} : { effect: packet.effect },
			health: packet.health,
			money: packet.money,
			energy: packet.energy,
			gems: packet.gems,
			tokens: packet.tokens,
			oneshot: packet.oneshot,
			...packet.materials?.length ? { materials: packet.materials } : {},
			...packet.petLove ? { petLove: Math.sign(packet.petLove) } : {},
			...packet.karma ? { karma: Math.sign(packet.karma) } : {},
			...packet.randomChoiceAffectionId ? { randomChoiceAffectionId: packet.randomChoiceAffectionId } : {},
			...outcomeConsequences(packet)
		});
	}

	@fromServerTranslator(CommandReportBigEventFightResultRes, ReportBigEventFightResultRes)
	public static translateBigEventFightResult(_context: PacketContext, packet: CommandReportBigEventFightResultRes): Promise<ReportBigEventFightResultRes> {
		return asyncMakeFromServerPacket(ReportBigEventFightResultRes, {
			eventId: packet.eventId,
			possibilityId: packet.possibilityId,
			outcomeId: packet.outcomeId,
			monsterId: packet.monsterId,
			won: packet.won,
			...packet.fledAffectionId ? { fledAffectionId: packet.fledAffectionId } : {},
			experience: packet.experience,
			...packet.effect === undefined ? {} : { effect: packet.effect },
			health: packet.health,
			money: packet.money,
			...packet.lostScore ? { lostScore: packet.lostScore } : {},
			...outcomeConsequences(packet)
		});
	}

	@fromServerTranslator(CommandReportStayInCity, ReportStayInCity)
	public static translateStayInCity(_context: PacketContext, _packet: CommandReportStayInCity): Promise<ReportStayInCity> {
		return asyncMakeFromServerPacket(ReportStayInCity, {});
	}

	@fromServerTranslator(CommandReportChooseDestinationRes, ReportDestinationRes)
	public static translateDestination(_context: PacketContext, packet: CommandReportChooseDestinationRes): Promise<ReportDestinationRes> {
		return asyncMakeFromServerPacket(ReportDestinationRes, {
			...packet.cityStayScore ? { cityStayScore: packet.cityStayScore } : {},
			...packet.randomDestinationAffectionId
				? {
					randomDestination: {
						affectionId: packet.randomDestinationAffectionId, mapId: packet.mapId, mapTypeId: packet.mapTypeId
					}
				}
				: {}
		});
	}
}
