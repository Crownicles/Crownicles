import {
	AffectionEffects, AffectionSoftening
} from "../types/AlterationTypes";
import { AlterationConstants } from "../constants/AlterationConstants";
import {
	FIGHT_BACKGROUND_EFFECTS,
	FIGHT_BACKGROUND_STATS,
	FightAffectedStats,
	FightAffectionShare,
	FightBackgroundEffect,
	FightBackgroundEffectId,
	FightBackgroundStat,
	FighterAffectionEffects
} from "../types/FightAffection";

/**
 * The background effects of an affection in a fight, drawn from what it declares: the fragile flag raises the damages
 * taken, the healing multiplier reduces the heals as outside the fights, and its fight multipliers change the stats.
 * A multiplier of 1 changes nothing and is left out
 * @param effects
 */
export function getFightBackgroundEffects(effects: AffectionEffects): FightBackgroundEffect[] {
	const multipliers: Record<FightBackgroundEffectId, number | undefined> = {
		[FIGHT_BACKGROUND_EFFECTS.DAMAGE_TAKEN]: effects.fragile ? AlterationConstants.FRAGILE_FIGHT_DAMAGE_TAKEN_MULTIPLIER : undefined,
		[FIGHT_BACKGROUND_EFFECTS.HEALING]: effects.healingMultiplier,
		[FIGHT_BACKGROUND_EFFECTS.ATTACK]: effects.fight?.attackMultiplier,
		[FIGHT_BACKGROUND_EFFECTS.DEFENSE]: effects.fight?.defenseMultiplier,
		[FIGHT_BACKGROUND_EFFECTS.SPEED]: effects.fight?.speedMultiplier
	};
	return Object.values(FIGHT_BACKGROUND_EFFECTS)
		.map(effect => ({
			effect,
			multiplier: multipliers[effect] ?? 1
		}))
		.filter(backgroundEffect => backgroundEffect.multiplier !== 1);
}

/**
 * Whether the weapon softening of an affection changes its background effects in the fights: a better healing (the frost
 * aspect brings the fever down). A smaller spread health loss only counts outside the fights, and the protection from
 * the starting state is told by the starting state itself
 * @param softening - The softening of the affection by the equipped weapon, null when the weapon does not soften it
 */
export function softensFightEffects(softening: AffectionSoftening | null): boolean {
	return softening?.healingMultiplier !== undefined;
}

/**
 * The multiplier a background effect of the affection applies to a value of the fighter, 1 when it has none
 * @param affection
 * @param effect
 */
export function getFightBackgroundMultiplier(affection: FighterAffectionEffects | null, effect: FightBackgroundEffectId): number {
	return (affection?.backgroundEffects ?? [])
		.filter(backgroundEffect => backgroundEffect.effect === effect)
		.reduce((multiplier, backgroundEffect) => multiplier * backgroundEffect.multiplier, 1);
}

/**
 * The part of the affection in a value of the fighter, to explain it next to the value. Undefined when the affection
 * does not change it
 * @param affection
 * @param effect
 */
export function getFightAffectionShare(affection: FighterAffectionEffects | null, effect: FightBackgroundEffectId): FightAffectionShare | undefined {
	const multiplier = getFightBackgroundMultiplier(affection, effect);
	return affection && multiplier !== 1
		? {
			affectionId: affection.affectionId,
			multiplier
		}
		: undefined;
}

function isBackgroundStat(effect: FightBackgroundEffectId): effect is FightBackgroundStat {
	return (FIGHT_BACKGROUND_STATS as readonly FightBackgroundEffectId[]).includes(effect);
}

/**
 * The stats the affection modifies during the whole fight, undefined when it modifies none
 * @param affection
 */
export function getFightAffectedStats(affection: FighterAffectionEffects | null): FightAffectedStats | undefined {
	const stats = (affection?.backgroundEffects ?? [])
		.map(backgroundEffect => backgroundEffect.effect)
		.filter(isBackgroundStat);
	return affection && stats.length > 0
		? {
			affectionId: affection.affectionId,
			stats
		}
		: undefined;
}

/**
 * Whether the affection does something in the fight: a starting state, set or avoided, or a background effect.
 * An affection doing nothing is not shown
 * @param affection
 */
export function actsInFight(affection: FighterAffectionEffects | null | undefined): affection is FighterAffectionEffects {
	return Boolean(affection?.startingState) || (affection?.backgroundEffects.length ?? 0) > 0;
}
