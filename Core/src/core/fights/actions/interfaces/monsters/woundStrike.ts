import { Fighter } from "../../../fighter/Fighter";
import {
	attackInfo, statsInfo
} from "../../FightActionController";
import { isWeakeningAlteration } from "../../WeakeningAlterations";
import { FightActionFunc } from "../../../../../data/FightAction";
import { simpleDamageFightAction } from "../../templates/SimpleDamageFightActionTemplate";
import { FightActionStatus } from "../../../../../../../Lib/src/types/FightActionStatus";

const WEAKENED_TARGET_MULTIPLIER = 1.3;

function isWeakened(fighter: Fighter): boolean {
	return fighter.alteration !== null && isWeakeningAlteration(fighter.alteration);
}

/**
 * Heavy strike, even heavier on an opponent weakened by an alteration, unless the attacker thinks it has already won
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
	if (result.attackStatus === FightActionStatus.MISSED || sender.isOverconfident() || !isWeakened(receiver)) {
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
