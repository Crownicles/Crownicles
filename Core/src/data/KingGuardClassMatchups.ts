import { readFileSync } from "fs";

/**
 * Advantage, in rating points, of the players of a class (first key) over the guards of a class (second key), beyond what
 * their ratings say: positive when the player has the upper hand. Each row is centered, since the rating of the player
 * already holds its strength against all the guards.
 */
type KingGuardClassMatchups = Record<string, Record<string, number>>;

/*
 * Estimated by a simulated tournament between the guards of the library, then corrected with the fights of the players
 * against the guards (#5241). To estimate again when the classes are rebalanced
 */
export const KING_GUARD_CLASS_MATCHUPS_PATH = "resources/kingGuards/classMatchups.json";

let matchups: KingGuardClassMatchups | undefined;

/**
 * Advantage of a player over the guards of a class, in rating points. The players of a class without estimated matchups have none
 * @param playerClassId
 * @param guardClassId
 */
export function getKingGuardClassMatchup(playerClassId: number, guardClassId: number): number {
	matchups ??= JSON.parse(readFileSync(KING_GUARD_CLASS_MATCHUPS_PATH, "utf8")) as KingGuardClassMatchups;
	return matchups[playerClassId]?.[guardClassId] ?? 0;
}
