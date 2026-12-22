import { Fighter } from "./Fighter";
import { MonsterFighter } from "./MonsterFighter";
import {
	FightAction, FightActionDataController
} from "../../../data/FightAction";
import { VeilTalismanConstants } from "../../../../../Lib/src/constants/VeilTalismanConstants";

/**
 * Sorren, the rival of Brann, who thinks he has won as soon as his opponent falters
 */
export class RivalFighter extends MonsterFighter {
	override getReactionTo(opponent: Fighter): FightAction | null {
		if (this.isOverconfident()) {
			return null;
		}
		return opponent.getEnergy() < opponent.getMaxEnergy() * VeilTalismanConstants.OVERCONFIDENCE_ENERGY_RATIO
			? FightActionDataController.instance.getById(VeilTalismanConstants.OVERCONFIDENCE_ACTION_ID) ?? null
			: null;
	}
}
