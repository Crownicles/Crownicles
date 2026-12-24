import {
	ALTERATION_END_CAUSES, ALTERATION_SLOTS
} from "../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../Lib/src/constants/LogsConstants";
import { bufferUntilCommit } from "../../../../Lib/src/locks/scheduleAfterCommit";
import {
	Locked, LockedRowNotFoundError
} from "../../../../Lib/src/locks/withLockedEntities";
import {
	CrowniclesPacket, makePacket
} from "../../../../Lib/src/packets/CrowniclesPacket";
import {
	CommandReportCityOfferChangedRes, CommandReportDoctorRes, CommandReportNotEnoughMoneyRes
} from "../../../../Lib/src/packets/commands/CommandReportPacket";
import { ReactionCollectorCityData } from "../../../../Lib/src/packets/interaction/ReactionCollectorCity";
import { City } from "../../data/City";
import { findCityClosingAlteration } from "../alterations/CityAlterations";
import { endAlterationUnderLock } from "../alterations/PlayerAlterations";
import { Player } from "../database/game/models/Player";
import { refuseSpendingWhileInDebt } from "../death/FrozenMoney";
import { getHighestRemedyPrice } from "../utils/ApothecaryShopItems";
import { withLockedPlayerAndMissions } from "../utils/withLockedPlayerAndMissions";

type DoctorOffer = Pick<ReactionCollectorCityData, "doctorPrice" | "health" | "mapLocationId" | "affectionSheet">;

export function getDoctorPrice(level: number, city: City): number {
	const remedy = getHighestRemedyPrice(level);
	return remedy + Math.max(remedy, ...city.inns.flatMap(inn => inn.rooms.map(room => room.price)));
}

function canReachDoctor(player: Player, city: City, mapId: number, date: Date): boolean {
	return player.insideCity && player.getDestinationId() === mapId && city.maps.includes(mapId)
		&& !player.isDead() && !findCityClosingAlteration(player, date);
}

function matchesTreatment(player: Player, offer: DoctorOffer, date: Date): boolean {
	if (offer.health.current !== player.getHealth() || offer.health.max !== player.getMaxHealth()) {
		return false;
	}
	const affection = player.getAffection(date);
	if (!affection || affection.isBeneficial) {
		return !offer.affectionSheet && offer.health.current < offer.health.max;
	}
	return offer.affectionSheet?.affectionId === affection.id && offer.affectionSheet.endTime === player.affectionEndDate?.valueOf();
}

function matchesOffer(player: Player, city: City, offer: DoctorOffer, date: Date): boolean {
	return canReachDoctor(player, city, offer.mapLocationId, date)
		&& offer.doctorPrice === getDoctorPrice(player.level, city)
		&& matchesTreatment(player, offer, date);
}

async function treatUnderLock(player: Locked<Player>, city: City, offer: DoctorOffer, response: CrowniclesPacket[]): Promise<void> {
	const date = new Date();
	const price = offer.doctorPrice;
	if (!price || !matchesOffer(player, city, offer, date)) {
		response.push(makePacket(CommandReportCityOfferChangedRes, {}));
		return;
	}
	if (refuseSpendingWhileInDebt(player, response)) {
		return;
	}
	if (player.money < price) {
		response.push(makePacket(CommandReportNotEnoughMoneyRes, { missingMoney: price - player.money }));
		return;
	}
	await player.spendMoney({
		amount: price, response, reason: NumberChangeReason.DOCTOR
	});

	// Settle outstanding damage and clear the whole fusion before healing, including its healing cap.
	if (offer.affectionSheet) {
		await endAlterationUnderLock(player, {
			slot: ALTERATION_SLOTS.AFFECTION, cause: ALTERATION_END_CAUSES.DOCTOR, response, notify: false, date
		});
	}
	const missing = player.getMaxHealth() - player.getHealth();
	if (missing > 0) {
		await player.addHealth({
			amount: missing, response, reason: NumberChangeReason.DOCTOR
		});
	}
	response.push(makePacket(CommandReportDoctorRes, {
		health: player.getHealth(),
		moneySpent: price,
		...offer.affectionSheet ? { curedAffectionId: offer.affectionSheet.affectionId } : {}
	}));
}

export async function handleDoctorReaction(player: Player, city: City, offer: DoctorOffer, response: CrowniclesPacket[]): Promise<void> {
	try {
		await withLockedPlayerAndMissions(player.id, locked =>
			bufferUntilCommit(response, packets => treatUnderLock(locked, city, offer, packets)));
	}
	catch (error) {
		if (!(error instanceof LockedRowNotFoundError)) {
			throw error;
		}
		response.push(makePacket(CommandReportCityOfferChangedRes, {}));
	}
}
