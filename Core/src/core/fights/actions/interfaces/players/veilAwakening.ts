import { FightActionController } from "../../FightActionController";
import { FightActionFunc } from "../../../../../data/FightAction";
import {
	customMessageActionResult, FightStatBuffed
} from "../../../../../../../Lib/src/types/FightActionResult";
import { FightStatModifierOperation } from "../../../../../../../Lib/src/types/FightStatModifierOperation";

/**
 * Share of its maximum energy the player gets back
 */
const ENERGY_RATIO = 0.05;

/**
 * What is left of the damages and of the defense of the opponent, who does not know where to strike anymore
 */
const OPPONENT_MULTIPLIERS = {
	DAMAGE: 0.6,
	DEFENSE: 0.6
} as const;

/**
 * Brann throws the veil to the player during the duel: the alteration of the player vanishes, and the opponent is thrown
 * off for the rest of the fight
 */
const use: FightActionFunc = (sender, receiver, fightAction) => {
	const result = customMessageActionResult();
	sender.removeAlteration();
	FightActionController.applyBuff(result, {
		selfTarget: true,
		stat: FightStatBuffed.ENERGY,
		operator: FightStatModifierOperation.ADDITION,
		value: Math.round(sender.getMaxEnergy() * ENERGY_RATIO)
	}, sender, fightAction);
	FightActionController.applyBuff(result, {
		selfTarget: false,
		stat: FightStatBuffed.DAMAGE_BOOST,
		operator: FightStatModifierOperation.MULTIPLIER,
		value: OPPONENT_MULTIPLIERS.DAMAGE,
		duration: Infinity
	}, receiver, fightAction);
	FightActionController.applyBuff(result, {
		selfTarget: false,
		stat: FightStatBuffed.DEFENSE,
		operator: FightStatModifierOperation.MULTIPLIER,
		value: OPPONENT_MULTIPLIERS.DEFENSE
	}, receiver, fightAction);
	return result;
};

export default use;
