import { FightConstants } from "../../../../../../../Lib/src/constants/FightConstants";
import { customMessageActionResult } from "../../../../../../../Lib/src/types/FightActionResult";
import {
	FightActionDataController, FightActionFunc
} from "../../../../../data/FightAction";

/**
 * Study of the opponent by a fighter who lost its calm: it follows a wound strike, see there
 */
const use: FightActionFunc = sender => {
	sender.nextFightAction = FightActionDataController.instance.getById(FightConstants.FIGHT_ACTIONS.MONSTER.WOUND_STRIKE) ?? null;
	return customMessageActionResult();
};

export default use;
