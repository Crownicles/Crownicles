import {
	AffectionNotice, AffectionSheet, ExtraDamage, HealthAffectionShare, RemedyAvailability
} from "ws-packets/src/objects/Affection";
import { BlessingType } from "ws-packets/src/objects/BlessingType";
import { AppIcons } from "@/src/AppIcons";
import { formatTimeUntil } from "@/src/display/ItemEffects";
import { joinLines } from "@/src/display/Paragraphs";
import { gameRules } from "@/src/rules/GameRules";
import { joinFacts } from "@/src/display/Facts";
import { i18n } from "@/src/translations/i18n";

export type AffectionTiming = Pick<AffectionSheet, "endTime" | "pendingTrigger">;

export function affectionName(affectionId: string): string {
	return i18n.t(`models:alterations.names.${affectionId}`);
}

export function affectionIcon(affectionId: string): string | null {
	return AppIcons.getIconOrNull(`effects.${affectionId}`);
}

/** How long an affection still lasts: its time, then the moment of the journey it waits for, if any. */
export function affectionTimeLeft({
	endTime, pendingTrigger
}: AffectionTiming, now: number): string {
	if (endTime <= now) {
		return i18n.t(pendingTrigger ? `app:affection.until.${pendingTrigger}` : "app:affection.ending");
	}
	return i18n.t(pendingTrigger ? `app:affection.atLeast.${pendingTrigger}` : "app:affection.timeLeft", { time: formatTimeUntil(endTime, now) });
}

/** What the affection does outside the fights, one sentence per effect. */
export function affectionEffects(sheet: AffectionSheet): string[] {
	const {
		healthCapPercent, lingeringLossMinHealth
	} = gameRules().affections;
	return sheet.effects.map(effect => i18n.t(`models:alterations.effects.${effect}`, {
		healthCap: healthCapPercent, minHealth: lingeringLossMinHealth
	}));
}

/** Some names of the game are written in lower case, for the middle of a sentence. */
export function capitalized(text: string): string {
	return text.charAt(0).toLocaleUpperCase(i18n.language) + text.slice(1);
}

/** For a word translated to stand alone that now follows a colon. */
export function uncapitalized(text: string): string {
	return text.charAt(0).toLocaleLowerCase(i18n.language) + text.slice(1);
}

function cureResult(cure: NonNullable<RemedyAvailability["cure"]>): string {
	return cure.remainingAffectionId
		? i18n.t("app:affection.partialCure", { affection: affectionName(cure.remainingAffectionId) })
		: i18n.t("app:affection.fullCure");
}

export type RemedyLine = {
	remedy: RemedyAvailability["remedy"]; at: RemedyAvailability["source"]; icon: string | null; name: string; source: string; ready: boolean;
};

/** Where a remedy is found, what it cures of a fusion of affections, and when it can be taken again. */
function remedyLine(remedy: RemedyAvailability, now: number): RemedyLine {
	const waiting = remedy.availableAt !== undefined && remedy.availableAt > now;
	return {
		remedy: remedy.remedy,
		at: remedy.source,
		icon: AppIcons.getIconOrNull(`alterationRemedies.${remedy.remedy}`),
		name: i18n.t(`models:alterations.remedies.${remedy.remedy}`),
		source: joinLines([
			capitalized(i18n.t(`models:alterations.remedySources.${remedy.source}`, {
				cookingLevel: remedy.cookingLevel, ...remedy.progression
			})),
			remedy.cure && cureResult(remedy.cure),
			waiting && i18n.t("app:affection.availableIn", { time: formatTimeUntil(remedy.availableAt ?? now, now) })
		]),
		ready: remedy.atHand === true && !waiting
	};
}

/** The remedies in reach first: they are what the player can act on now. */
export function remedyLines(sheet: AffectionSheet, now: number): RemedyLine[] {
	const lines = sheet.remedies.map(remedy => remedyLine(remedy, now));
	return [...lines.filter(line => line.ready), ...lines.filter(line => !line.ready)];
}

/** What a bed, a meal or a visit cures of the affection of the player, or null when it does nothing against it. */
export function remedyOutcome(sheet: AffectionSheet | undefined, remedy: RemedyAvailability["remedy"]): string | null {
	const cure = sheet?.remedies.find(candidate => candidate.remedy === remedy)?.cure;
	const cures = sheet?.remedies.some(candidate => candidate.remedy === remedy) ?? false;
	if (!sheet || !cures) {
		return null;
	}
	return i18n.t(cure?.remainingAffectionId ? "app:affection.curesPartly" : "app:affection.cures", {
		affection: affectionName(sheet.affectionId),
		...cure?.remainingAffectionId ? { remaining: affectionName(cure.remainingAffectionId) } : {}
	});
}

function affectionList(names: string[]): string {
	return names.join(", ");
}

/** The affections a dose of a cooked remedy cures, then those it only eases, with what it leaves of them. */
export function curedByRemedy(remedy: string): string | null {
	const treated = gameRules().affections.cookedRemedies[remedy] ?? [];
	const cured = treated.filter(({ remainingAffectionId }) => !remainingAffectionId).map(({ affectionId }) => affectionName(affectionId));
	const eased = treated.flatMap(({
		affectionId, remainingAffectionId
	}) => remainingAffectionId
		? [
			i18n.t("app:affection.easedTo", {
				affection: affectionName(affectionId), remaining: affectionName(remainingAffectionId)
			})
		]
		: []);
	return joinFacts([
		cured.length > 0 ? i18n.t("app:affection.remedyCures", { affections: affectionList(cured) }) : null,
		eased.length > 0 ? i18n.t("app:affection.remedyEases", { affections: affectionList(eased) }) : null
	]) || null;
}

/** The damage an affection added is already in the health lost: this says how much of it is its doing. */
export function extraDamageStory(extra: ExtraDamage | undefined): string | null {
	return extra
		? i18n.t("app:affection.extraDamage", {
			affectionId: extra.affectionId, amount: extra.amount
		})
		: null;
}

/** A heal or a loss of health the affection of the player changed. */
export function healthShareStory(share: HealthAffectionShare): string {
	if (share.nominal < 0) {
		return i18n.t("app:affection.extraDamage", {
			affectionId: share.affectionId, amount: share.nominal - share.affected
		});
	}
	return i18n.t("models:alterations.healthShare.heal", {
		reason: i18n.t("models:alterations.healthShare.reason", {
			context: share.affectionId, affectionId: share.affectionId
		}),
		affected: share.affected,
		nominal: share.nominal
	});
}

/** The coins a blessing added are already in the amount won: this says how many are its doing. */
export function moneyBlessingStory(bonus: number | undefined): string | null {
	return bonus
		? i18n.t("bot:moneyBlessingBonus", {
			blessingId: BlessingType.MONEY_BOOST, amount: bonus
		})
		: null;
}

/** What just happened to the affection of the player: a new one, one made worse, or the same for longer. */
export function noticeCaption(notice: AffectionNotice, now: number): string {
	const {
		sheet, previousAffectionId, activity
	} = notice;
	const timeLeft = affectionTimeLeft(sheet, now);
	return joinLines([
		previousAffectionId === sheet.affectionId ? i18n.t("app:affection.prolonged", { timeLeft }) : timeLeft,
		previousAffectionId && previousAffectionId !== sheet.affectionId && i18n.t("app:affection.replaces", { affection: affectionName(previousAffectionId) }),
		activity && i18n.t("app:affection.activity", {
			activity: affectionName(activity.id), time: formatTimeUntil(activity.endTime, now)
		})
	]);
}
