import { PlayerBaseFighter } from "../fighter/PlayerBaseFighter";

// The intense attack cannot knock out: below this share of energy, it wastes most of its damage
const INTENSE_ATTACK_MIN_ENERGY_RATIO = 0.2;

/**
 * Check if the opponent has enough energy left to take an intense attack, which is never a finishing move
 * @param opponent
 */
export function canTakeIntenseAttack(opponent: PlayerBaseFighter): boolean {
	return opponent.getEnergy() > opponent.getMaxEnergy() * INTENSE_ATTACK_MIN_ENERGY_RATIO;
}
