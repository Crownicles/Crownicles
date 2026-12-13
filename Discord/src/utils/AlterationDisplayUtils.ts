import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import { HealthAffectionShare } from "../../../Lib/src/types/AlterationTypes";
import { Effect } from "../../../Lib/src/types/Effect";
import {
	AFFECTION_MINIMUM_DURATION_TRIGGERS,
	ALTERATION_END_CAUSES,
	ALTERATION_REMEDIES,
	AlterationEndCause,
	CookedRemedy
} from "../../../Lib/src/constants/AlterationConstants";
import { PlayerAlterationEndedPacket } from "../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import {
	asMilliseconds, millisecondsToMinutes
} from "../../../Lib/src/utils/TimeUtils";
import { StringUtils } from "./StringUtils";
import {
	AffectionSheet, RemedyAvailability
} from "../../../Lib/src/types/AffectionSheet";

/**
 * Causes of an end told to the player: the remedies, natural ends need no explanation
 */
const TOLD_END_CAUSES: ReadonlySet<AlterationEndCause> = new Set([...Object.values(ALTERATION_REMEDIES), ALTERATION_END_CAUSES.COOKED_REMEDY]);

/**
 * Causes of an end telling the end in their own way instead of the description of the alteration: waking up before the
 * end of the sleep is no restful awakening
 */
const END_CAUSES_WITH_OWN_DESCRIPTION: ReadonlySet<AlterationEndCause> = new Set([ALTERATION_END_CAUSES.FORCED_WAKE]);

/**
 * How long the affection still lasts: its remaining time, or the trigger it waits for once its time is over
 * @param affectionId
 * @param endTime - Normal end of the affection
 * @param lng
 * @param now
 */
export function formatAffectionLasting(affectionId: string, endTime: number, lng: Language, now = Date.now()): string {
	if (endTime > now) {
		return i18n.t("commands:report.affectionTimeLeft", {
			lng,
			affectionId,
			time: i18n.formatDuration(millisecondsToMinutes(asMilliseconds(endTime - now)), lng)
		});
	}
	const waitsForDestination = Effect.getById(affectionId)?.minimumDurationTrigger === AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE;
	return i18n.t(waitsForDestination ? "commands:report.affectionUntilDestination" : "commands:report.affectionUntilEvent", {
		lng,
		affectionId
	});
}

/**
 * The affections a cooked remedy cures, with their emoji
 * @param remedy
 * @param lng
 */
export function formatAffectionsCuredBy(remedy: CookedRemedy, lng: Language): string {
	return Effect.getAffectionsCuredBy(remedy)
		.map(affection => i18n.t("models:alterations.nameWithEmote", {
			lng,
			affectionId: affection.id
		}))
		.join(", ");
}

/**
 * The affection of the player, how long it lasts and the fusions whose effects it kept, one per line
 * @param affection - The affection with its normal end
 * @param lng
 * @param now
 */
export function formatAffectionWithInheritance(affection: {
	id: string;
	endTime: number;
	inheritedFrom?: string[];
}, lng: Language, now = Date.now()): string {
	return StringUtils.joinLines([
		formatAffectionLasting(affection.id, affection.endTime, lng, now),
		...(affection.inheritedFrom ?? []).map(affectionId => i18n.t("commands:report.affectionInherited", {
			lng,
			affectionId
		}))
	]);
}

/**
 * The part of a health change due to the affection of the player
 * @param share
 * @param lng
 */
export function formatHealthShare(share: HealthAffectionShare, lng: Language): string {
	if (share.nominal < 0) {
		return i18n.t("models:alterations.healthShare.loss", {
			lng,
			affectionId: share.affectionId,
			affected: -share.affected,
			share: share.nominal - share.affected
		});
	}
	return i18n.t("models:alterations.healthShare.heal", {
		lng,
		affectionId: share.affectionId,
		affected: share.affected,
		nominal: share.nominal
	});
}

/**
 * The message telling the end of an alteration, with what remains and the health it gave back
 * @param packet
 * @param lng
 */
export function buildAlterationEndedDescription(packet: PlayerAlterationEndedPacket, lng: Language): string {
	const description = END_CAUSES_WITH_OWN_DESCRIPTION.has(packet.cause)
		? i18n.t(`models:alterations.ended.causeDescriptions.${packet.cause}`, { lng })
		: i18n.t(`models:alterations.ended.descriptions.${packet.alterationId}`, { lng });
	const cause = TOLD_END_CAUSES.has(packet.cause) ? i18n.t(`models:alterations.ended.causes.${packet.cause}`, { lng }) : null;
	return StringUtils.joinParagraphs([
		cause ? `${description} ${cause}` : description,
		StringUtils.joinLines([
			packet.healthRecovered
				? i18n.t("models:alterations.ended.healthRecovered", {
					lng,
					health: packet.healthRecovered
				})
				: null,
			packet.healthAffectionShare ? formatHealthShare(packet.healthAffectionShare, lng) : null
		]),
		packet.remainingAffectionId
			? i18n.t("models:alterations.ended.remainingAffection", {
				lng,
				affectionId: packet.remainingAffectionId
			})
			: null
	]);
}

function formatTimeLeft(endTime: number, lng: Language, now: number): string {
	return i18n.formatDuration(millisecondsToMinutes(asMilliseconds(endTime - now)), lng);
}

/**
 * One remedy of a sheet and where to find it, with the time before it can be taken again
 */
function formatRemedy(remedy: RemedyAvailability, lng: Language, now: number): string {
	const params = {
		lng,
		remedy: remedy.remedy,
		source: remedy.source,
		cookingLevel: remedy.cookingLevel
	};
	if (remedy.availableAt === undefined || remedy.availableAt <= now) {
		return i18n.t("models:alterations.sheet.remedy", params);
	}
	return i18n.t("models:alterations.sheet.remedyAvailableIn", {
		...params,
		time: formatTimeLeft(remedy.availableAt, lng, now)
	});
}

/**
 * The natural end of the affection: its remaining time, or the trigger it waits for once its time is over
 */
function formatNaturalEnd(sheet: AffectionSheet, lng: Language, now: number): string {
	if (sheet.endTime > now) {
		return i18n.t("models:alterations.sheet.naturalEnd", {
			lng,
			time: formatTimeLeft(sheet.endTime, lng, now)
		});
	}
	const waitsForDestination = Effect.getById(sheet.affectionId)?.minimumDurationTrigger === AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE;
	return i18n.t(waitsForDestination ? "models:alterations.sheet.naturalEndAfterDestination" : "models:alterations.sheet.naturalEndAfterEvent", { lng });
}

/**
 * The full sheet of an affection: its name and how long it lasts, what it does, and each of its remedies with where to
 * find it, then its natural end. An affection always tells how to cure it
 * @param sheet
 * @param lng
 * @param now
 */
export function formatAffectionSheet(sheet: AffectionSheet, lng: Language, now = Date.now()): string {
	return StringUtils.joinParagraphs([
		StringUtils.joinLines([
			formatAffectionWithInheritance({
				id: sheet.affectionId,
				endTime: sheet.endTime,
				inheritedFrom: sheet.inheritedFrom
			}, lng, now),
			...sheet.effects.map(effect => i18n.t(`models:alterations.effects.${effect}`, { lng }))
		]),
		StringUtils.joinLines([
			i18n.t("models:alterations.sheet.remediesTitle", { lng }),
			...sheet.remedies.map(remedy => formatRemedy(remedy, lng, now)),
			formatNaturalEnd(sheet, lng, now)
		])
	]);
}

/**
 * The sheet of an affection in one line, for the head of the report: its name, how long it lasts and its remedies
 * @param sheet
 * @param lng
 * @param now
 */
export function formatAffectionHeadline(sheet: AffectionSheet, lng: Language, now = Date.now()): string {
	return StringUtils.joinLines([
		formatAffectionWithInheritance({
			id: sheet.affectionId,
			endTime: sheet.endTime,
			inheritedFrom: sheet.inheritedFrom
		}, lng, now),
		sheet.remedies.length > 0
			? i18n.t("models:alterations.sheet.remediesHeadline", {
				lng,
				remedies: sheet.remedies.map(remedy => i18n.t(`{emote:alterationRemedies.${remedy.remedy}} $t(models:alterations.remedies.${remedy.remedy})`, { lng })).join(", ")
			})
			: null
	]);
}
