import { Fighter } from "../../../fighter/Fighter";
import {
	attackInfo, FightActionController, statsInfo
} from "../../FightActionController";
import { FightAlterations } from "../../FightAlterations";
import { FightActionFunc } from "../../../../../data/FightAction";
import { simpleDamageFightAction } from "../../templates/SimpleDamageFightActionTemplate";
import { RandomUtils } from "../../../../../../../Lib/src/utils/RandomUtils";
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

const WEAKENED_TARGET_MULTIPLIER = 1.5;

const BLEEDING_PROBABILITY = 0.25;

/**
 * Strike hitting harder a target already weakened by an alteration, and sometimes opening a wound on another one
 */
const use: FightActionFunc = (sender, receiver) => {
	const isTargetWeakened = receiver.alteration !== null && WEAKENING_ALTERATIONS.includes(receiver.alteration.id);
	const result = simpleDamageFightAction(
		{
			sender,
			receiver
		},
		{
			critical: 5,
			failure: 10
		},
		{
			attackInfo: getAttackInfo(),
			statsInfo: getStatsInfo(sender, receiver)
		},
		isTargetWeakened ? WEAKENED_TARGET_MULTIPLIER : 1
	);
	if (result.attackStatus === FightActionStatus.MISSED) {
		return result;
	}
	if (isTargetWeakened) {
		return {
			...result,
			customMessage: true
		};
	}
	if (RandomUtils.crowniclesRandom.bool(BLEEDING_PROBABILITY)) {
		FightActionController.applyAlteration(result, {
			selfTarget: false,
			alteration: FightAlterations.BLEEDING
		}, receiver);
	}
	return result;
};

export default use;

function getAttackInfo(): attackInfo {
	return {
		minDamage: 25,
		averageDamage: 95,
		maxDamage: 160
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
			0.6,
			0.4
		]
	};
}
