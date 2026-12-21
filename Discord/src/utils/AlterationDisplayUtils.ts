import {
	bold, italic, unorderedList
} from "discord.js";
import i18n from "../translations/i18n";
import { CrowniclesIcons } from "../../../Lib/src/CrowniclesIcons";
import {
	REMEDY_SOURCES, RemedySource
} from "../../../Lib/src/constants/AffectionSheetConstants";
import { Language } from "../../../Lib/src/Language";
import { HealthAffectionShare } from "../../../Lib/src/types/AlterationTypes";
import { Effect } from "../../../Lib/src/types/Effect";
import {
	AFFECTION_MINIMUM_DURATION_TRIGGERS,
	ALTERATION_END_CAUSES,
	ALTERATION_REMEDIES,
	AlterationConstants,
	AlterationEndCause,
	CookedRemedy
} from "../../../Lib/src/constants/AlterationConstants";
import { PlayerAlterationEndedPacket } from "../../../Lib/src/packets/events/PlayerAlterationEndedPacket";
import { PlayerAffectionFallenPacket } from "../../../Lib/src/packets/events/PlayerAffectionFallenPacket";
import type { TimedAffectionData } from "../../../Lib/src/packets/commands/CommandReportPacket";
import { printTimeBeforeDate } from "../../../Lib/src/utils/TimeUtils";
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

function formatDeadline(affection: Pick<AffectionSheet, "endTime" | "pendingTrigger">, lng: Language): string {
	const time = printTimeBeforeDate(affection.endTime);
	if (!affection.pendingTrigger) {
		return time;
	}
	return i18n.t(`models:alterations.sheet.minimum.${affection.pendingTrigger}`, {
		lng, time
	});
}

function formatAffectionLasting(affection: TimedAffectionData, lng: Language, now: number): string {
	const { id: affectionId } = affection;
	if (!affection.pendingTrigger || affection.endTime > now) {
		return i18n.t("commands:report.affectionTimeLeft", {
			lng,
			affectionId,
			time: formatDeadline(affection, lng)
		});
	}
	const waitsForDestination = affection.pendingTrigger === AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE;
	return i18n.t(waitsForDestination ? "commands:report.affectionUntilDestination" : "commands:report.affectionUntilEvent", {
		lng,
		affectionId
	});
}

/** In an action result, only mention a pending event once it is the last condition left. */
function actionTiming(affection: TimedAffectionData, now: number): TimedAffectionData {
	if (affection.endTime <= now) {
		return affection;
	}
	return {
		id: affection.id, endTime: affection.endTime
	};
}

export function formatActionAffection(affection: TimedAffectionData, lng: Language, now = Date.now()): string {
	return formatAffectionLasting(actionTiming(affection, now), lng, now);
}

/**
 * The inventory and apothecary show the result of one dose. The drink menu previews just the active affection.
 * @param remedy
 * @param lng
 */
export function formatAffectionsCuredBy(remedy: CookedRemedy, lng: Language): string {
	const byOutcome = new Map<Effect | null, string[]>();
	for (const affection of Effect.getAffectionsCuredBy(remedy)) {
		const remaining = affection.partialCureOf(remedy);
		const names = byOutcome.get(remaining) ?? [];
		names.push(i18n.t(`models:alterations.names.${affection.id}`, { lng }));
		byOutcome.set(remaining, names);
	}
	return Array.from(byOutcome, ([remaining, names]) => remaining
		? `${names.join(" / ")} → ${i18n.t(`models:alterations.names.${remaining.id}`, { lng })}`
		: names.join(", ")).join(", ");
}

function timedAffection(sheet: AffectionSheet): TimedAffectionData {
	return {
		id: sheet.affectionId,
		endTime: sheet.endTime,
		...sheet.pendingTrigger ? { pendingTrigger: sheet.pendingTrigger } : {},
		...sheet.inheritedFrom ? { inheritedFrom: sheet.inheritedFrom } : {}
	};
}

export function formatSheetDuration(sheet: AffectionSheet, lng: Language): string {
	return formatActionAffection(timedAffection(sheet), lng);
}

/**
 * The affection of the player, how long it lasts and the fusions whose effects it kept, one per line
 * @param affection - The affection with its normal end
 * @param lng
 * @param now
 */
export function formatAffectionWithInheritance(affection: TimedAffectionData, lng: Language, now = Date.now()): string {
	return StringUtils.joinLines([
		formatAffectionLasting(affection, lng, now),
		formatInheritance(affection.inheritedFrom, lng)
	]);
}

function formatInheritance(inheritedFrom: string[] | undefined, lng: Language): string {
	return StringUtils.joinLines((inheritedFrom ?? []).map(affectionId => italic(i18n.t("commands:report.affectionInherited", {
		lng,
		affectionId
	}))));
}

/**
 * The part of a health change due to the affection of the player
 * @param share
 * @param lng
 */
export function formatHealthShare(share: HealthAffectionShare, lng: Language): string {
	const reason = i18n.t("models:alterations.healthShare.reason", {
		lng, context: share.affectionId, affectionId: share.affectionId
	});
	if (share.nominal < 0) {
		return i18n.t("models:alterations.healthShare.loss", {
			lng,
			reason,
			affected: -share.affected,
			share: share.nominal - share.affected
		});
	}
	return i18n.t("models:alterations.healthShare.heal", {
		lng,
		reason,
		affected: share.affected,
		nominal: share.nominal
	});
}

export function formatSleepRecovery(recovery: Pick<PlayerAlterationEndedPacket, "healthRecovered" | "healthAffectionShare">, lng: Language): string {
	if (recovery.healthAffectionShare) {
		return formatHealthShare(recovery.healthAffectionShare, lng);
	}
	return recovery.healthRecovered
		? i18n.t("models:alterations.ended.healthRecovered", {
			lng, health: recovery.healthRecovered
		})
		: "";
}

function formatAlterationEnd(packet: PlayerAlterationEndedPacket, lng: Language): string {
	const description = END_CAUSES_WITH_OWN_DESCRIPTION.has(packet.cause)
		? i18n.t(`models:alterations.ended.causeDescriptions.${packet.cause}`, { lng })
		: i18n.t(`models:alterations.ended.descriptions.${packet.alterationId}`, { lng });
	const cause = TOLD_END_CAUSES.has(packet.cause) ? i18n.t(`models:alterations.ended.causes.${packet.cause}`, { lng }) : null;
	const healingRestored = !packet.remainingAffectionId && Effect.getById(packet.alterationId)?.effects.healingMultiplier;
	return [
		description,
		cause,
		healingRestored && i18n.t("commands:report.status.healingRestored", { lng })
	].filter(Boolean).join(" ");
}

/**
 * The message telling the end of an alteration, with what remains and the health it gave back
 * @param packet
 * @param lng
 */
export function buildAlterationEndedDescription(packet: PlayerAlterationEndedPacket, lng: Language): string {
	const effects = packet.remainingEffects && formatEffects(packet.remainingEffects, lng);
	if (packet.cause === ALTERATION_END_CAUSES.COOKED_REMEDY && packet.remainingAffectionId) {
		return StringUtils.joinLines([
			i18n.t("models:alterations.sheet.partialCure", {
				lng, affectionId: packet.remainingAffectionId
			}),
			effects
		]);
	}
	return StringUtils.joinLines([
		formatAlterationEnd(packet, lng),
		formatSleepRecovery(packet, lng),
		packet.remainingAffectionId
			? i18n.t("models:alterations.ended.remainingAffection", {
				lng,
				affectionId: packet.remainingAffectionId
			})
			: null,
		effects
	]);
}

export function formatActivityTimeLeft(endTime: number, lng: Language): string {
	return `${CrowniclesIcons.affectionSheet.naturalEnd} ${i18n.t("commands:profile.timeLeft.fieldName", { lng })} ${printTimeBeforeDate(endTime)}`;
}

const LOCAL_REMEDIES: ReadonlySet<RemedySource> = new Set([
	REMEDY_SOURCES.INVENTORY,
	REMEDY_SOURCES.CITY_INN,
	REMEDY_SOURCES.HOME_BED,
	REMEDY_SOURCES.HOME_OR_INN
]);

function isLocalRemedyReady(remedy: RemedyAvailability, now: number): boolean {
	return LOCAL_REMEDIES.has(remedy.source) && (remedy.availableAt === undefined || remedy.availableAt <= now);
}

export function isInnRemedyReady(remedy: RemedyAvailability): boolean {
	const atInn = remedy.source === REMEDY_SOURCES.CITY_INN || remedy.source === REMEDY_SOURCES.HOME_OR_INN;
	return atInn && isLocalRemedyReady(remedy, Date.now());
}

/**
 * One remedy of a sheet and where to find it, with the time before it can be taken again
 */
function formatRemedySource(remedy: RemedyAvailability, lng: Language, now: number): string {
	const params = {
		lng,
		remedy: remedy.remedy,
		source: remedy.source,
		cookingLevel: remedy.cookingLevel,
		...remedy.progression
	};
	if (remedy.availableAt === undefined || remedy.availableAt <= now) {
		return i18n.t("models:alterations.sheet.remedy", params);
	}
	return italic(i18n.t("models:alterations.sheet.remedyAvailableIn", {
		...params,
		time: printTimeBeforeDate(remedy.availableAt)
	}));
}

function formatCureResult(affection: Effect, remedy: RemedyAvailability["remedy"], lng: Language): string {
	const remaining = affection.partialCureOf(remedy);
	return remaining
		? i18n.t("models:alterations.sheet.partialCure", {
			lng, affectionId: remaining.id
		})
		: i18n.t("models:alterations.sheet.fullCure", { lng });
}

function formatRemedy(sheet: AffectionSheet, remedy: RemedyAvailability, lng: Language, now: number): string {
	const source = formatRemedySource(remedy, lng, now);
	const affection = Effect.getById(sheet.affectionId);
	if (!affection?.isFusion) {
		return source;
	}
	return `${source} → ${formatCureResult(affection, remedy.remedy, lng)}`;
}

export function formatCityRemedy(sheet: AffectionSheet | undefined, remedy: RemedyAvailability["remedy"], lng: Language): string {
	const affection = sheet && Effect.getById(sheet.affectionId);
	if (!affection?.isCuredBy(remedy)) {
		return "";
	}
	return i18n.t("commands:report.city.heal.effect", {
		lng, affectionId: affection.id, result: formatCureResult(affection, remedy, lng)
	});
}

/**
 * The natural end of the affection: its remaining time, or the trigger it waits for once its time is over
 */
function formatNaturalEnd(sheet: Pick<AffectionSheet, "endTime" | "pendingTrigger">, lng: Language, now: number): string {
	if (!sheet.pendingTrigger || sheet.endTime > now) {
		return i18n.t("models:alterations.sheet.naturalEnd", {
			lng,
			time: formatDeadline(sheet, lng)
		});
	}
	const waitsForDestination = sheet.pendingTrigger === AFFECTION_MINIMUM_DURATION_TRIGGERS.DESTINATION_CHOICE;
	return i18n.t(waitsForDestination ? "models:alterations.sheet.naturalEndAfterDestination" : "models:alterations.sheet.naturalEndAfterEvent", { lng });
}

function formatEffects(ids: AffectionSheet["effects"], lng: Language): string {
	const effects = ids.map(effect => i18n.t(`models:alterations.effects.${effect}`, {
		lng,
		healthCap: AlterationConstants.INJURED_MAX_HEALTH_RATIO * 100,
		minHealth: AlterationConstants.SPREAD_HEALTH_LOSS_MIN_HEALTH
	}));
	return effects.length > 1 ? unorderedList(effects) : effects[0] ?? "";
}

export function formatAffectionNotice(notice: PlayerAffectionFallenPacket, lng: Language, options: { nameInTitle?: boolean } = {}): string {
	const {
		sheet, previousAffectionId
	} = notice;
	const now = Date.now();
	const timing = actionTiming(timedAffection(sheet), now);
	const state = options.nameInTitle ? formatNaturalEnd(timing, lng, now) : formatAffectionLasting(timing, lng, now);
	if (previousAffectionId === sheet.affectionId) {
		return i18n.t("commands:report.status.extended", {
			lng, state
		});
	}
	const previous = previousAffectionId && i18n.t("models:alterations.nameWithEmote", {
		lng, affectionId: previousAffectionId
	});
	return StringUtils.joinLines([
		previous ? `${previous} → ${state}` : state,
		formatEffects(sheet.effects, lng),
		notice.activity && formatActivityPause(notice.activity.id, notice.activity.endTime, lng),
		notice.canContinueTravel && i18n.t("commands:report.status.roadOpen", { lng })
	]);
}

export function formatActivityPause(affectionId: string, endTime: number, lng: Language): string {
	return StringUtils.joinLines([
		i18n.t("models:alterations.nameWithEmote", {
			lng, affectionId
		}),
		i18n.t("commands:report.status.paused", {
			lng, time: printTimeBeforeDate(endTime)
		})
	]);
}

function healthPotionHint(sheet: AffectionSheet, lng: Language, now: number): string | null {
	if (sheet.endTime <= now || !Effect.getById(sheet.affectionId)?.canBeEasedByHealthPotion()) {
		return null;
	}
	return i18n.t("models:alterations.sheet.healthPotion", {
		lng,
		minutes: AlterationConstants.HEALTH_POTION_MINUTES_PER_POWER
	});
}

export function formatAffectionSections(sheet: AffectionSheet, lng: Language, now = Date.now()): string[] {
	const remedies = [...sheet.remedies].sort((a, b) => Number(isLocalRemedyReady(b, now)) - Number(isLocalRemedyReady(a, now)));
	const sections = [
		StringUtils.joinLines([
			`${CrowniclesIcons.effects[sheet.affectionId]} ${bold(i18n.t(`models:alterations.names.${sheet.affectionId}`, { lng }))}`,
			formatInheritance(sheet.inheritedFrom, lng),
			formatEffects(sheet.effects, lng),
			formatNaturalEnd(sheet, lng, now)
		])
	];
	if (remedies.length > 0) {
		sections.push(StringUtils.joinLines([
			`${CrowniclesIcons.affectionSheet.heal} ${i18n.t("models:alterations.sheet.remediesTitle", { lng })}`,
			...remedies.map(remedy => formatRemedy(sheet, remedy, lng, now)),
			healthPotionHint(sheet, lng, now)
		]));
	}
	return sections;
}

export function formatAffectionSheet(sheet: AffectionSheet, lng: Language, now = Date.now()): string {
	return StringUtils.joinParagraphs(formatAffectionSections(sheet, lng, now));
}

/**
 * Keep the report focused on the consequences and remedies at hand. The heal menu lists every alternative.
 * @param sheet
 * @param lng
 * @param now
 */
export function formatAffectionHeadline(sheet: AffectionSheet, lng: Language, now = Date.now()): string {
	const localRemedy = sheet.remedies.find(remedy => isLocalRemedyReady(remedy, now));
	return StringUtils.joinLines([
		formatAffectionWithInheritance(timedAffection(sheet), lng, now),
		formatEffects(sheet.effects, lng),
		localRemedy && formatRemedy(sheet, localRemedy, lng, now)
	]);
}
