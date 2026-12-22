import { FightActionController } from "../../FightActionController";
import { FightActionFunc } from "../../../../../data/FightAction";
import {
	customMessageActionResult, FightStatBuffed
} from "../../../../../../../Lib/src/types/FightActionResult";
import { FightStatModifierOperation } from "../../../../../../../Lib/src/types/FightStatModifierOperation";

/**
 * Share of its maximum energy the opponent gets back
 */
const OPPONENT_ENERGY_RATIO = 0.05;

/**
 * What is left of the damages and of the defense of a fighter who thinks it has already won
 */
const OVERCONFIDENT_MULTIPLIERS = {
	DAMAGE: 0.6,
	DEFENSE: 0.6
} as const;

/**
 * The fighter thinks it has already won and lowers its guard for the rest of the fight: its opponent takes the opportunity to
 * recover from the alteration weakening it
 */
const use: FightActionFunc = (sender, receiver, fightAction) => {
	const result = customMessageActionResult();
	sender.becomeOverconfident();
	receiver.recoverFromWeakness();
	FightActionController.applyBuff(result, {
		selfTarget: true,
		stat: FightStatBuffed.DAMAGE_BOOST,
		operator: FightStatModifierOperation.MULTIPLIER,
		value: OVERCONFIDENT_MULTIPLIERS.DAMAGE,
		duration: Infinity
	}, sender, fightAction);
	FightActionController.applyBuff(result, {
		selfTarget: true,
		stat: FightStatBuffed.DEFENSE,
		operator: FightStatModifierOperation.MULTIPLIER,
		value: OVERCONFIDENT_MULTIPLIERS.DEFENSE
	}, sender, fightAction);
	FightActionController.applyBuff(result, {
		selfTarget: false,
		stat: FightStatBuffed.ENERGY,
		operator: FightStatModifierOperation.ADDITION,
		value: Math.round(receiver.getMaxEnergy() * OPPONENT_ENERGY_RATIO)
	}, receiver, fightAction);
	return result;
};

export default use;
