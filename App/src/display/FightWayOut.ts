import { FightIntroduction } from "ws-packets/src/objects/Fight";

/** Neither a boss, met on the road, nor a friendly fight, asked from a profile, belongs to the arena. */
export function leadsBackToArena(introduction: FightIntroduction | null): boolean {
	return !introduction?.opponent.monsterId && !introduction?.friendly;
}
