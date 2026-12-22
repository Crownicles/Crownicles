import { Fighter } from "../../../fighter/Fighter";
import {
	attackInfo, statsInfo
} from "../../FightActionController";
import { FightAlterations } from "../../FightAlterations";
import { isVeiled } from "../../VeiledFighter";
import { FightActionFunc } from "../../../../../data/FightAction";
import { simpleDamageFightAction } from "../../templates/SimpleDamageFightActionTemplate";
import { FightActionStatus } from "../../../../../../../Lib/src/types/FightActionStatus";

/**
 * States the attacker takes advantage of. The ones a fighter gives itself to fight better (concentration, protection)
 * are not weaknesses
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

const WEAKENED_TARGET_MULTIPLIER = 1.3;

function isWeakened(fighter: Fighter): boolean {
	return fighter.alteration !== null && WEAKENING_ALTERATIONS.includes(fighter.alteration.id) && !isVeiled(fighter);
}

/**
 * Heavy strike, even heavier on an opponent weakened by an alteration that no veil hides
 */
const use: FightActionFunc = (sender, receiver) => {
	const result = simpleDamageFightAction(
		{
			sender,
			receiver
		},
		{
			critical: 5,
			failure: 15
		},
		{
			attackInfo: getAttackInfo(),
			statsInfo: getStatsInfo(sender, receiver)
		}
	);
	if (result.attackStatus === FightActionStatus.MISSED || !isWeakened(receiver)) {
		return result;
	}

	// Not given to the template: its multiplier stands for summoned allies, and is displayed as such
	return {
		...result,
		damages: Math.round((result.damages ?? 0) * WEAKENED_TARGET_MULTIPLIER),
		customMessage: true
	};
};

export default use;

function getAttackInfo(): attackInfo {
	return {
		minDamage: 80,
		averageDamage: 215,
		maxDamage: 330
	};
}

function getStatsInfo(sender: Fighter, receiver: Fighter): statsInfo {
	return {
		attackerStats: [
			sender.getAttack(),
			sender.getSpeed()
		],
		defenderStats: [
			receiver.getDefense(),
			receiver.getSpeed()
		],
		statsEffect: [
			0.7,
			0.3
		]
	};
}
