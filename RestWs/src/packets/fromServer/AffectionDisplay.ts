import { AffectionSheet as LibAffectionSheet } from "../../../../Lib/src/types/AffectionSheet";
import { PlayerAffectionFallenPacket } from "../../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import {
	AffectionNotice, AffectionSheet
} from "../../../../WsPackets/src/objects/Affection";

export function affectionSheet(sheet: LibAffectionSheet): AffectionSheet {
	return {
		affectionId: sheet.affectionId,
		endTime: sheet.endTime,
		...sheet.pendingTrigger ? { pendingTrigger: sheet.pendingTrigger } : {},
		effects: [...sheet.effects],
		...sheet.inheritedFrom?.length ? { inheritedFrom: [...sheet.inheritedFrom] } : {},
		remedies: sheet.remedies.map(remedy => ({ ...remedy }))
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
