import type Player from "../database/game/models/Player";
import { Effect } from "../../../../Lib/src/types/Effect";
import {
	FightConstants, FightRole
} from "../../../../Lib/src/constants/FightConstants";
import {
	FIGHT_STARTING_STATE_OUTCOMES, FighterAffectionEffects, FightStartingState, FightStartingStateOutcome
} from "../../../../Lib/src/types/FightAffection";
import {
	actsInFight, getFightBackgroundEffects, softensFightEffects
} from "../../../../Lib/src/utils/FightAffectionUtils";
import { EnchantmentUtils } from "../utils/EnchantmentUtils";
import { AffectionEffects } from "../../../../Lib/src/types/AlterationTypes";

/**
 * The affection of a player counting in a fight. In attack, while it lasts. In defense, during its normal duration only,
 * without the extension until the next event: an absent player is not weakened for days
 * @param player
 * @param role
 * @param date
 */
export function getFightAffection(player: Player, role: FightRole, date = new Date()): Effect | null {
	if (role === FightConstants.FIGHT_ROLES.DEFENDER && player.affectionRemainingTime(date) <= 0) {
		return null;
	}
	return player.getAffection(date);
}

/**
 * Whether the weapon enchantment protects the fighter from the starting alteration of its affection: the enchantment of
 * the opposite element protects from it, unless the affection lost this protection (a fusion)
 */
function isProtectedByWeapon(affection: Effect, alterationId: string, weaponEnchantmentId: string | null): weaponEnchantmentId is string {
	return Boolean(affection.effects.softening?.protectsFromStartingAlteration)
		&& EnchantmentUtils.getWeaponAlterationEnchantment(weaponEnchantmentId)?.protectedAlterationId === alterationId;
}

function resolveStartingState(affection: Effect, weaponEnchantmentId: string | null): FightStartingState | undefined {
	const alterationId = affection.effects.fight?.startingAlteration;
	if (!alterationId) {
		return undefined;
	}
	return isProtectedByWeapon(affection, alterationId, weaponEnchantmentId)
		? {
			alterationId,
			outcome: FIGHT_STARTING_STATE_OUTCOMES.AVOIDED,
			enchantmentId: weaponEnchantmentId
		}
		: {
			alterationId,
			outcome: FIGHT_STARTING_STATE_OUTCOMES.SET
		};
}

/**
 * The background effects of an affection in a fight, softened by the weapon enchantment of the opposite element, and that
 * enchantment when it softened them
 */
function resolveBackgroundEffects(
	affection: Effect,
	weaponEnchantmentId: string | null,
	effects: AffectionEffects
): Pick<FighterAffectionEffects, "backgroundEffects" | "softenedBy"> {
	const backgroundEffects = getFightBackgroundEffects(affection.effectsSoftenedBy(effects, weaponEnchantmentId));
	return weaponEnchantmentId && softensFightEffects(affection.softeningFor(weaponEnchantmentId))
		? {
			backgroundEffects,
			softenedBy: weaponEnchantmentId
		}
		: { backgroundEffects };
}

/**
 * What an affection does in the fight of a fighter: its starting state, set or avoided by the enchantment of its weapon,
 * and its background effects, softened by that enchantment (the frost aspect brings the fever down)
 * @param affection
 * @param weaponEnchantmentId
 * @param effects - What the affection does, with the effects it inherited from a replaced fusion
 */
export function resolveFighterAffection(
	affection: Effect,
	weaponEnchantmentId: string | null,
	effects: AffectionEffects = affection.effects
): FighterAffectionEffects {
	const startingState = resolveStartingState(affection, weaponEnchantmentId);
	return {
		affectionId: affection.id,
		...startingState ? { startingState } : {},
		...resolveBackgroundEffects(affection, weaponEnchantmentId, effects)
	};
}

/**
 * The effects of the affection of a player in its fights, with those a fusion left to the affection that replaced it.
 * The starting state stays the one of the affection itself
 */
function fightEffectsOf(player: Player, affection: Effect): AffectionEffects {
	return affection.effectsWithInheritance(player.getAffectionInheritance());
}

/**
 * The affection of a player and what it does in a fight, null when no affection counts in the fight
 * @param player
 * @param role
 * @param weaponEnchantmentId
 */
export function getFighterAffection(player: Player, role: FightRole, weaponEnchantmentId: string | null): FighterAffectionEffects | null {
	const affection = getFightAffection(player, role);
	return affection ? resolveFighterAffection(affection, weaponEnchantmentId, fightEffectsOf(player, affection)) : null;
}

/**
 * What the affection of a player will do in its fights, to warn it before it decides to fight. Undefined when the
 * affection would do nothing
 * @param player
 * @param weaponEnchantmentId
 */
export function getFightAffectionWarning(player: Player, weaponEnchantmentId: string | null): FighterAffectionEffects | undefined {
	const affection = getFighterAffection(player, FightConstants.FIGHT_ROLES.ATTACKER, weaponEnchantmentId);
	return actsInFight(affection) ? affection : undefined;
}

/**
 * The affection making the player flee the fight of an event, which then counts as a defeat. Null when the player fights
 * @param player
 * @param date
 */
export function getEventFightFleeingAffection(player: Player, date = new Date()): Effect | null {
	const affection = getFightAffection(player, FightConstants.FIGHT_ROLES.ATTACKER, date);
	return affection && fightEffectsOf(player, affection).fight?.fleesEventFights ? affection : null;
}

/**
 * The starting state the affection gave a fighter in a past fight, from the outcome the logs keep. Undefined when it gave
 * none
 * @param affection
 * @param outcome - Null when the affection gave no starting state
 */
function rebuildStartingState(affection: Effect, outcome: FightStartingStateOutcome | null): FightStartingState | undefined {
	const alterationId = affection.effects.fight?.startingAlteration;
	if (!outcome || !alterationId) {
		return undefined;
	}
	const enchantmentId = outcome === FIGHT_STARTING_STATE_OUTCOMES.AVOIDED ? affection.effects.softening?.enchantmentId : undefined;
	return {
		alterationId,
		outcome,
		...enchantmentId ? { enchantmentId } : {}
	};
}

/**
 * What the affection of a fighter did in a past fight, from what the logs keep: the affection, the outcome of its
 * starting state and whether the weapon softened its background effects. Null when the affection no longer exists or did
 * nothing. The effects inherited from a replaced fusion are not logged: only the healing Famélique can keep from
 * Affaibli is missing here
 * @param affectionId
 * @param outcome - Null when the affection gave no starting state
 * @param softened - Whether the weapon of the opposite element softened its background effects
 */
export function rebuildFighterAffection(affectionId: string, outcome: FightStartingStateOutcome | null, softened = false): FighterAffectionEffects | null {
	const affection = Effect.getById(affectionId);
	if (!affection?.isAffection()) {
		return null;
	}
	const startingState = rebuildStartingState(affection, outcome);
	const softeningEnchantmentId = softened ? affection.effects.softening?.enchantmentId ?? null : null;
	const rebuilt: FighterAffectionEffects = {
		affectionId,
		...startingState ? { startingState } : {},
		...resolveBackgroundEffects(affection, softeningEnchantmentId, affection.effects)
	};
	return actsInFight(rebuilt) ? rebuilt : null;
}
