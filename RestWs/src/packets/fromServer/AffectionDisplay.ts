import {
	AffectionSheet as LibAffectionSheet, RemedyAvailability as LibRemedyAvailability
} from "../../../../Lib/src/types/AffectionSheet";
import {
	REMEDY_SOURCES, RemedySource
} from "../../../../Lib/src/constants/AffectionSheetConstants";
import { Effect } from "../../../../Lib/src/types/Effect";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import {
	AffectionNotice, AffectionSheet, RemedyAvailability
} from "../../../../WsPackets/src/objects/Affection";

/** Remedies the player reaches where they stand, a bag, a bed or an inn, as opposed to those to look for elsewhere. */
const SOURCES_AT_HAND: ReadonlySet<RemedySource> = new Set([
	REMEDY_SOURCES.INVENTORY,
	REMEDY_SOURCES.CITY_INN,
	REMEDY_SOURCES.HOME_BED,
	REMEDY_SOURCES.HOME_OR_INN
]);

/** A fusion of affections is the only one a remedy may cure partly: only then is the result of each remedy worth telling. */
function cureResult(affection: Effect | null, remedy: LibRemedyAvailability): Pick<RemedyAvailability, "cure"> {
	if (!affection?.isFusion) {
		return {};
	}
	const remaining = affection.partialCureOf(remedy.remedy);
	return { cure: remaining ? { remainingAffectionId: remaining.id } : {} };
}

export function affectionSheet(sheet: LibAffectionSheet): AffectionSheet {
	const affection = Effect.getById(sheet.affectionId);
	return {
		affectionId: sheet.affectionId,
		endTime: sheet.endTime,
		...sheet.pendingTrigger ? { pendingTrigger: sheet.pendingTrigger } : {},
		effects: [...sheet.effects],
		...sheet.inheritedFrom?.length ? { inheritedFrom: [...sheet.inheritedFrom] } : {},
		remedies: sheet.remedies.map(remedy => ({
			...remedy,
			...SOURCES_AT_HAND.has(remedy.source) ? { atHand: true } : {},
			...cureResult(affection, remedy)
		})),
		...affection?.canBeEasedByHealthPotion() ? { easedByHealthPotions: true } : {}
	};
}

/** The player identifier stays on the server: the notice only ever goes to the player it is about. */
export function affectionNotice(notice: PlayerAffectionFallenPacket): AffectionNotice {
	return {
		sheet: affectionSheet(notice.sheet),
		...notice.previousAffectionId ? { previousAffectionId: notice.previousAffectionId } : {},
		...notice.activity ? { activity: { ...notice.activity } } : {}
	};
}

export function optionalAffectionNotice(notice?: PlayerAffectionFallenPacket): { affectionNotice?: AffectionNotice } {
	return notice ? { affectionNotice: affectionNotice(notice) } : {};
}
