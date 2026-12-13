import i18n from "../translations/i18n";
import { Language } from "../../../Lib/src/Language";
import {
	FIGHT_STARTING_STATE_OUTCOMES,
	FightAffectionShare,
	FightBackgroundEffect,
	FighterAffectionEffects,
	FightStartingState
} from "../../../Lib/src/types/FightAffection";
import { FightConstants } from "../../../Lib/src/constants/FightConstants";
import { toSignedPercent } from "../../../Lib/src/utils/StringUtils";

/**
 * Who reads what an affection does in a fight: the player before deciding to fight, or anyone about a fighter
 */
export const FIGHT_AFFECTION_PERSPECTIVES = {
	// Before the fight, to the player: « vous commencerez le combat gelé »
	SELF: "self",

	// About a fighter: « commence le combat gelé »
	FIGHTER: "fighter"
} as const;

export type FightAffectionPerspective = typeof FIGHT_AFFECTION_PERSPECTIVES[keyof typeof FIGHT_AFFECTION_PERSPECTIVES];

/**
 * The change of a multiplier as a signed percentage, split in its operator and its amount for the texts
 * @param multiplier
 */
function percentChange(multiplier: number): {
	operator: string; amount: number;
} {
	const percent = toSignedPercent(multiplier);
	return {
		operator: percent >= 0 ? FightConstants.OPERATOR.PLUS : FightConstants.OPERATOR.MINUS,
		amount: Math.abs(percent)
	};
}

function startingStateKey(startingState: FightStartingState): string {
	if (startingState.outcome === FIGHT_STARTING_STATE_OUTCOMES.SET) {
		return "startingStateSet";
	}
	return startingState.enchantmentId ? "startingStateAvoided" : "startingStateAvoidedByWeapon";
}

function formatBackgroundEffect(backgroundEffect: FightBackgroundEffect, lng: Language): string {
	return i18n.t(`models:alterations.fight.backgroundEffects.${backgroundEffect.effect}`, {
		lng,
		...percentChange(backgroundEffect.multiplier)
	});
}

/**
 * What an affection does in a fight, on one line: its starting state, set or avoided, the weapon softening it, and its
 * background effects (« 🥵 Brûlé : son Aspect de givre l'en protège », « 🤧 Fiévreux : commence le combat confus, son
 * Aspect de givre l'adoucit et soins reçus -25 % »)
 * @param affection
 * @param perspective
 * @param lng
 */
export function formatFighterAffection(affection: FighterAffectionEffects, perspective: FightAffectionPerspective, lng: Language): string {
	const {
		startingState, softenedBy
	} = affection;
	const effects = [
		...startingState
			? [
				i18n.t(`models:alterations.fight.${perspective}.${startingStateKey(startingState)}`, {
					lng,
					alterationId: startingState.alterationId,
					enchantmentId: startingState.enchantmentId
				})
			]
			: [],
		...softenedBy
			? [
				i18n.t(`models:alterations.fight.${perspective}.softened`, {
					lng,
					enchantmentId: softenedBy
				})
			]
			: [],
		...affection.backgroundEffects.map(backgroundEffect => formatBackgroundEffect(backgroundEffect, lng))
	];
	return i18n.t("models:alterations.fight.line", {
		lng,
		affectionId: affection.affectionId,
		effects: new Intl.ListFormat(lng, { type: "conjunction" }).format(effects)
	});
}

/**
 * The part of an affection in a value of a fight action, to put next to the value (« dont +25 % 🤕 »)
 * @param share
 * @param value - The damages or the energy recovered
 * @param lng
 */
export function formatFightAffectionShare(share: FightAffectionShare, value: "damages" | "energy", lng: Language): string {
	return i18n.t(`commands:fight.actions.affectionShares.${value}`, {
		lng,
		affectionId: share.affectionId,
		...percentChange(share.multiplier)
	});
}

/**
 * What the affection of an attacked player did in the fight, for the notification of the attack, with the hint of the
 * Talisman du Voile, which hides from the ranked fights during an affection. Empty when the affection did nothing
 * @param affection
 * @param lng
 */
export function formatDefenderAffection(affection: FighterAffectionEffects | undefined, lng: Language): string {
	if (!affection) {
		return "";
	}
	return i18n.t("notifications:fightChallenge.affection", {
		lng,
		affection: formatFighterAffection(affection, FIGHT_AFFECTION_PERSPECTIVES.FIGHTER, lng)
	}) + i18n.t("notifications:fightChallenge.veilHint", { lng });
}
