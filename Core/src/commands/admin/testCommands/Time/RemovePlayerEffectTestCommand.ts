import {
	ExecuteTestCommandLike, ITestCommand
} from "../../../../core/CommandsTest";
import {
	endAlterationUnderLock, runUnderAlterationsLock
} from "../../../../core/alterations/PlayerAlterations";
import {
	ALTERATION_END_CAUSES, ALTERATION_SLOTS
} from "../../../../../../Lib/src/constants/AlterationConstants";
import { NumberChangeReason } from "../../../../../../Lib/src/constants/LogsConstants";

export const commandInfo: ITestCommand = {
	name: "removeplayereffect",
	aliases: ["rmeffect"],
	description: "Retire immédiatement l'activité et l'affection du joueur testeur et le remet dans l'état normal"
};

/**
 * Remove the activity and the affection of your player
 */
const removePlayerEffectTestCommand: ExecuteTestCommandLike = async (player, _args, response) => {
	await runUnderAlterationsLock(player, async lockedPlayer => {
		for (const slot of [ALTERATION_SLOTS.ACTIVITY, ALTERATION_SLOTS.AFFECTION] as const) {
			await endAlterationUnderLock(lockedPlayer, {
				slot,
				cause: ALTERATION_END_CAUSES.TEST,
				reason: NumberChangeReason.TEST,
				response,
				notify: true
			});
		}
	});
	return "Vous n'avez plus d'effets !";
};

commandInfo.execute = removePlayerEffectTestCommand;
