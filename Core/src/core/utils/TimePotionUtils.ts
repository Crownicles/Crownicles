import type { Player } from "../database/game/models/Player";

/**
 * A time potion moves the travel on: not in a city, and not during an activity it cannot shorten (no drinking while
 * asleep)
 */
export function canDrinkTimePotion(player: Player): boolean {
	return !player.insideCity && player.canShortenActivityWithTimePotion();
}
