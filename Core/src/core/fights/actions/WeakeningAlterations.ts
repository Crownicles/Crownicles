import type { FightAlteration } from "../../../data/FightAlteration";
import { FightAlterations } from "./FightAlterations";

/**
 * Alterations weakening the fighter who suffers them, unlike the ones a fighter gives itself to fight better
 * (concentration, protection)
 */
const WEAKENING_ALTERATIONS: readonly string[] = [
	FightAlterations.BLEEDING,
	FightAlterations.BLIND,
	FightAlterations.BURNED,
	FightAlterations.CONFUSED,
	FightAlterations.CURSED,
	FightAlterations.FROZEN,
	FightAlterations.PARALYZED,
	FightAlterations.POISONED,
	FightAlterations.SLEEPING,
	FightAlterations.SLOWED,
	FightAlterations.STUNNED,
	FightAlterations.WEAK
];

export function isWeakeningAlteration(alteration: FightAlteration): boolean {
	return WEAKENING_ALTERATIONS.includes(alteration.id);
}
