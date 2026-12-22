import { FightConstants } from "../../../../../../../Lib/src/constants/FightConstants";
import {
	customMessageActionResult, customMessageFailActionResult
} from "../../../../../../../Lib/src/types/FightActionResult";
import {
	FightActionDataController, FightActionFunc
} from "../../../../../data/FightAction";

/**
 * Spend the turn studying the last action of the opponent, to punish it with the wound strike if it comes back.
 * There is nothing to study before the opponent acted
 */
const use: FightActionFunc = (sender, receiver) => {
	if (receiver.fightActionsHistory.length === 0) {
		return customMessageFailActionResult();
	}
	sender.nextFightAction = FightActionDataController.instance.getById(FightConstants.FIGHT_ACTIONS.MONSTER.WOUND_STRIKE) ?? null;
	return customMessageActionResult();
};

export default use;
