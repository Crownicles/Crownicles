import {
	FightAffectionShare, FightBackgroundEffect, FighterAffection, FightStartingState
} from "ws-packets/src/objects/Fight";
import { i18n } from "@/src/translations/i18n";

const PERCENTAGE_SCALE = 100;

/** Who reads what an affection does in a fight: the player before deciding to fight, or anyone about a fighter. */
export const AFFECTION_PERSPECTIVES = {
	SELF: "self", FIGHTER: "fighter"
} as const;
export type AffectionPerspective = typeof AFFECTION_PERSPECTIVES[keyof typeof AFFECTION_PERSPECTIVES];

/** The change of a multiplier as a signed percentage, split as the texts expect it. */
function percentChange(multiplier: number): {
	operator: string; amount: number;
} {
	const percent = Math.round((multiplier - 1) * PERCENTAGE_SCALE);
	return {
		operator: percent >= 0 ? "+" : "-", amount: Math.abs(percent)
	};
}

function startingStateKey(state: FightStartingState): string {
	if (state.outcome === "set") {
		return "startingStateSet";
	}
	return state.enchantmentId ? "startingStateAvoided" : "startingStateAvoidedByWeapon";
}

function backgroundEffect({
	effect, multiplier
}: FightBackgroundEffect): string {
	return i18n.t(`models:alterations.fight.backgroundEffects.${effect}`, percentChange(multiplier));
}

/** What an affection does in a fight, on one line: its starting state, the weapon softening it, then its lasting effects. */
export function fightAffection({
	affectionId, startingState, softenedBy, backgroundEffects
}: FighterAffection, perspective: AffectionPerspective): string {
	const effects = [
		...startingState
			? [
				i18n.t(`models:alterations.fight.${perspective}.${startingStateKey(startingState)}`, {
					count: 1, alterationId: startingState.alterationId, enchantmentId: startingState.enchantmentId
				})
			]
			: [],
		...softenedBy ? [i18n.t(`models:alterations.fight.${perspective}.softened`, { enchantmentId: softenedBy })] : [],
		...backgroundEffects.map(backgroundEffect)
	];
	return i18n.t("models:alterations.fight.line", {
		affectionId, effects: effects.join(", ")
	});
}

/** The part of an affection in the damage or the energy of a fight action, written next to the value. */
export function fightAffectionShare({
	affectionId, multiplier
}: FightAffectionShare, value: "damages" | "energy"): string {
	return i18n.t(`commands:fight.actions.affectionShares.${value}`, {
		affectionId, ...percentChange(multiplier)
	});
}
